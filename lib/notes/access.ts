import type { SharePermissionLevel } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export type NotePermission = SharePermissionLevel | null; // "EDIT" | "VIEW" | null

export interface NoteFolderNodeRecord {
  id: string;
  name: string;
  parentId: string | null;
  clientId: string | null;
  createdById: string | null;
}

export function mergeNotePermission(
  a: NotePermission,
  b: NotePermission
): NotePermission {
  if (a === "EDIT" || b === "EDIT") return "EDIT";
  if (a === "VIEW" || b === "VIEW") return "VIEW";
  return null;
}

export function resolveNoteFolderPermissionFromMaps(
  folderId: string,
  userId: string,
  isAdmin: boolean,
  folderMap: Map<string, NoteFolderNodeRecord>,
  userFolderAccessMap: Map<string, SharePermissionLevel>
): NotePermission {
  if (!folderMap.has(folderId)) return null;
  if (isAdmin) return "EDIT";

  let effective: NotePermission = null;
  let currentId: string | null = folderId;
  const visited = new Set<string>();

  while (currentId && !visited.has(currentId)) {
    visited.add(currentId);
    const folder = folderMap.get(currentId);
    if (!folder) break;

    if (folder.createdById === userId) {
      return "EDIT";
    }

    const explicit = userFolderAccessMap.get(currentId) ?? null;
    effective = mergeNotePermission(effective, explicit);
    if (effective === "EDIT") return "EDIT";

    currentId = folder.parentId;
  }

  return effective;
}

export async function canAccessNoteFolder(
  userId: string,
  folderId: string,
  isAdmin: boolean
): Promise<NotePermission> {
  if (isAdmin) {
    const exists = await prisma.noteFolder.findUnique({
      where: { id: folderId },
      select: { id: true },
    });
    return exists ? "EDIT" : null;
  }

  const [allFolders, userAccess] = await Promise.all([
    prisma.noteFolder.findMany({
      select: { id: true, name: true, parentId: true, clientId: true, createdById: true },
    }),
    prisma.noteFolderAccess.findMany({
      where: { userId },
      select: { folderId: true, permissionLevel: true },
    }),
  ]);

  const folderMap = new Map(allFolders.map((f) => [f.id, f]));
  const accessMap = new Map(userAccess.map((a) => [a.folderId, a.permissionLevel]));
  return resolveNoteFolderPermissionFromMaps(folderId, userId, false, folderMap, accessMap);
}

export async function canAccessNote(
  userId: string,
  noteId: string,
  isAdmin: boolean
): Promise<NotePermission> {
  const [note, directAccess] = await Promise.all([
    prisma.note.findUnique({
      where: { id: noteId },
      select: { id: true, folderId: true, createdById: true },
    }),
    prisma.noteAccess.findUnique({
      where: { noteId_userId: { noteId, userId } },
      select: { permissionLevel: true },
    }),
  ]);

  if (!note) return null;
  if (isAdmin || note.createdById === userId) return "EDIT";

  let effective: NotePermission = directAccess?.permissionLevel ?? null;
  if (effective === "EDIT") return "EDIT";

  if (note.folderId !== null) {
    const folderPerm = await canAccessNoteFolder(userId, note.folderId, false);
    effective = mergeNotePermission(effective, folderPerm);
  }

  return effective;
}

export async function getAccessibleNoteFolderContext(
  userId: string,
  isAdmin: boolean
): Promise<{
  folderMap: Map<string, NoteFolderNodeRecord>;
  folderPermissions: Map<string, NotePermission>;
  navigationFolderIds: Set<string>;
}> {
  const [allFolders, userFolderAccess, directNoteAccess, ownFolderNotes] = await Promise.all([
    prisma.noteFolder.findMany({
      select: { id: true, name: true, parentId: true, clientId: true, createdById: true },
      orderBy: { name: "asc" },
    }),
    prisma.noteFolderAccess.findMany({
      where: { userId },
      select: { folderId: true, permissionLevel: true },
    }),
    prisma.noteAccess.findMany({
      where: { userId },
      select: { note: { select: { folderId: true } } },
    }),
    prisma.note.findMany({
      where: { createdById: userId, folderId: { not: null } },
      select: { folderId: true },
    }),
  ]);

  const folderMap = new Map(allFolders.map((f) => [f.id, f]));
  const accessMap = new Map(userFolderAccess.map((a) => [a.folderId, a.permissionLevel]));
  const folderPermissions = new Map<string, NotePermission>();
  const navigationFolderIds = new Set<string>();

  for (const folder of allFolders) {
    const perm = resolveNoteFolderPermissionFromMaps(
      folder.id,
      userId,
      isAdmin,
      folderMap,
      accessMap
    );
    if (perm !== null) {
      folderPermissions.set(folder.id, perm);
      navigationFolderIds.add(folder.id);
    }
  }

  for (const row of directNoteAccess) {
    if (row.note.folderId) navigationFolderIds.add(row.note.folderId);
  }
  for (const row of ownFolderNotes) {
    if (row.folderId) navigationFolderIds.add(row.folderId);
  }

  const queue = Array.from(navigationFolderIds);
  while (queue.length > 0) {
    const id = queue.pop()!;
    const node = folderMap.get(id);
    if (node?.parentId && !navigationFolderIds.has(node.parentId)) {
      navigationFolderIds.add(node.parentId);
      queue.push(node.parentId);
    }
  }

  return { folderMap, folderPermissions, navigationFolderIds };
}

export async function wouldCreateNoteFolderCycle(
  folderId: string,
  targetParentId: string | null
): Promise<boolean> {
  if (!targetParentId) return false;
  if (targetParentId === folderId) return true;

  const allFolders = await prisma.noteFolder.findMany({
    select: { id: true, parentId: true },
  });
  const parentMap = new Map(allFolders.map((f) => [f.id, f.parentId]));

  let cursor: string | null = targetParentId;
  const visited = new Set<string>();
  while (cursor && !visited.has(cursor)) {
    if (cursor === folderId) return true;
    visited.add(cursor);
    cursor = parentMap.get(cursor) ?? null;
  }

  return false;
}
