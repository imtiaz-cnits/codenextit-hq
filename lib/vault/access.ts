import type { Prisma, SharePermissionLevel } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export type VaultPermission = SharePermissionLevel | null; // "EDIT" | "VIEW" | null

export interface VaultCustomField {
  label: string;
  value: string;
  isSecret?: boolean;
}

export interface VaultFolderNodeRecord {
  id: string;
  name: string;
  parentId: string | null;
  clientId: string | null;
  isSystem: boolean;
  createdById: string | null;
}

export function mergePermission(
  a: VaultPermission,
  b: VaultPermission
): VaultPermission {
  if (a === "EDIT" || b === "EDIT") return "EDIT";
  if (a === "VIEW" || b === "VIEW") return "VIEW";
  return null;
}

export function normalizeCustomFields(
  raw: Prisma.JsonValue | null | undefined
): VaultCustomField[] {
  if (!Array.isArray(raw)) return [];
  const result: VaultCustomField[] = [];
  for (const item of raw) {
    if (typeof item !== "object" || item === null || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    const label = typeof rec.label === "string" ? rec.label.trim() : "";
    const value = typeof rec.value === "string" ? rec.value : "";
    if (!label && !value) continue;
    result.push({
      label: label || "Field",
      value,
      isSecret: Boolean(rec.isSecret),
    });
  }
  return result;
}

/**
 * Resolves a user's effective permission ("EDIT" | "VIEW" | null) on a VaultFolder
 * by walking up the folder's parent chain with cycle protection.
 */
export function resolveFolderPermissionFromMaps(
  folderId: string,
  userId: string,
  isAdmin: boolean,
  folderMap: Map<string, VaultFolderNodeRecord>,
  userFolderAccessMap: Map<string, SharePermissionLevel>
): VaultPermission {
  if (!folderMap.has(folderId)) return null;
  if (isAdmin) return "EDIT";

  let effective: VaultPermission = null;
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
    effective = mergePermission(effective, explicit);
    if (effective === "EDIT") {
      return "EDIT";
    }

    currentId = folder.parentId;
  }

  return effective;
}

/**
 * Database-backed helper checking a user's permission on a specific folder.
 */
export async function canAccessFolder(
  userId: string,
  folderId: string,
  isAdmin: boolean
): Promise<VaultPermission> {
  if (isAdmin) {
    const exists = await prisma.vaultFolder.findUnique({
      where: { id: folderId },
      select: { id: true },
    });
    return exists ? "EDIT" : null;
  }

  const [allFolders, userAccess] = await Promise.all([
    prisma.vaultFolder.findMany({
      select: {
        id: true,
        name: true,
        parentId: true,
        clientId: true,
        isSystem: true,
        createdById: true,
      },
    }),
    prisma.vaultFolderAccess.findMany({
      where: { userId },
      select: { folderId: true, permissionLevel: true },
    }),
  ]);

  const folderMap = new Map(allFolders.map((f) => [f.id, f]));
  const accessMap = new Map(userAccess.map((a) => [a.folderId, a.permissionLevel]));
  return resolveFolderPermissionFromMaps(folderId, userId, false, folderMap, accessMap);
}

/**
 * Database-backed helper checking a user's permission on a specific credential.
 * Personal/unfiled credentials (`folderId === null`) remain private to the creator
 * and explicitly shared users, even for admins.
 */
export async function canAccessCredential(
  userId: string,
  credentialId: string,
  isAdmin: boolean
): Promise<VaultPermission> {
  const [credential, directAccess] = await Promise.all([
    prisma.vaultCredential.findUnique({
      where: { id: credentialId },
      select: { id: true, folderId: true, createdById: true },
    }),
    prisma.vaultCredentialAccess.findUnique({
      where: { credentialId_userId: { credentialId, userId } },
      select: { permissionLevel: true },
    }),
  ]);

  if (!credential) return null;
  if (credential.createdById === userId) return "EDIT";

  let effective: VaultPermission = directAccess?.permissionLevel ?? null;
  if (effective === "EDIT") return "EDIT";

  if (credential.folderId !== null) {
    const folderPerm = await canAccessFolder(userId, credential.folderId, isAdmin);
    effective = mergePermission(effective, folderPerm);
  }

  return effective;
}

/**
 * Returns a map of accessible folder IDs → effective permission, plus a set of
 * ancestor folder IDs required to render breadcrumb navigation cleanly.
 */
export async function getAccessibleVaultFolderContext(
  userId: string,
  isAdmin: boolean
): Promise<{
  folderMap: Map<string, VaultFolderNodeRecord>;
  folderPermissions: Map<string, VaultPermission>;
  navigationFolderIds: Set<string>;
}> {
  const [allFolders, userFolderAccess, directCredAccess, ownFolderCreds] = await Promise.all([
    prisma.vaultFolder.findMany({
      select: {
        id: true,
        name: true,
        parentId: true,
        clientId: true,
        isSystem: true,
        createdById: true,
      },
      orderBy: { name: "asc" },
    }),
    prisma.vaultFolderAccess.findMany({
      where: { userId },
      select: { folderId: true, permissionLevel: true },
    }),
    prisma.vaultCredentialAccess.findMany({
      where: { userId },
      select: { credential: { select: { folderId: true } } },
    }),
    prisma.vaultCredential.findMany({
      where: { createdById: userId, folderId: { not: null } },
      select: { folderId: true },
    }),
  ]);

  const folderMap = new Map(allFolders.map((f) => [f.id, f]));
  const accessMap = new Map(userFolderAccess.map((a) => [a.folderId, a.permissionLevel]));
  const folderPermissions = new Map<string, VaultPermission>();
  const navigationFolderIds = new Set<string>();

  for (const folder of allFolders) {
    const perm = resolveFolderPermissionFromMaps(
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

  // Folders containing credentials directly created by or shared with the user
  for (const row of directCredAccess) {
    if (row.credential.folderId) {
      navigationFolderIds.add(row.credential.folderId);
    }
  }
  for (const row of ownFolderCreds) {
    if (row.folderId) {
      navigationFolderIds.add(row.folderId);
    }
  }

  // Expand upwards so nested accessible/shared folders retain their ancestor tree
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

/**
 * Checks whether setting `folderId.parentId = targetParentId` would create a cycle.
 */
export async function wouldCreateFolderCycle(
  folderId: string,
  targetParentId: string | null
): Promise<boolean> {
  if (!targetParentId) return false;
  if (targetParentId === folderId) return true;

  const allFolders = await prisma.vaultFolder.findMany({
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
