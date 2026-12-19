"use client";

import * as React from "react";
import {
  Cpu,
  Edit,
  Folder,
  FolderPlus,
  Globe,
  Key,
  Mail,
  MoreVertical,
  Server,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { VaultFolderDto } from "@/app/actions/vault";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

export type VaultFolderSelection = null | "PERSONAL" | string;

export interface VaultCategoryMeta {
  value: string;
  label: string;
  icon: LucideIcon;
  color: string;
}

export const VAULT_DEFAULT_CATEGORIES: VaultCategoryMeta[] = [
  {
    value: "hosting",
    label: "Hosting",
    icon: Server,
    color: "bg-blue-500/10 text-blue-500 border-blue-500/20",
  },
  {
    value: "social_media",
    label: "Social Media",
    icon: Globe,
    color: "bg-purple-500/10 text-purple-500 border-purple-500/20",
  },
  {
    value: "email",
    label: "Email",
    icon: Mail,
    color: "bg-amber-500/10 text-amber-500 border-amber-500/20",
  },
  {
    value: "cpanel",
    label: "cPanel",
    icon: Cpu,
    color: "bg-rose-500/10 text-rose-500 border-rose-500/20",
  },
  {
    value: "admin_panel",
    label: "Admin Panel",
    icon: ShieldAlert,
    color: "bg-teal-500/10 text-teal-500 border-teal-500/20",
  },
  {
    value: "other",
    label: "Other",
    icon: Key,
    color: "bg-slate-500/10 text-slate-500 border-slate-500/20",
  },
];

export function getVaultCategoryInfo(cat: string): VaultCategoryMeta {
  const norm = (cat || "other").trim().toLowerCase();
  const match = VAULT_DEFAULT_CATEGORIES.find((item) => item.value === norm);
  if (match) return match;
  const formattedLabel = norm
    .replace(/_/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
  return {
    value: norm,
    label: formattedLabel || "Other",
    icon: Key,
    color: "bg-indigo-500/10 text-indigo-500 border-indigo-500/20",
  };
}

export function getVaultFaviconUrl(url: string | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  try {
    const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(normalized);
    const host = parsed.hostname.replace(/^www\./i, "");
    if (!host || !host.includes(".")) return null;
    return `https://logo.clearbit.com/${host}`;
  } catch {
    return null;
  }
}

const INITIALS_GRADIENTS = [
  "from-blue-500 to-indigo-600",
  "from-purple-500 to-pink-600",
  "from-emerald-500 to-teal-600",
  "from-amber-500 to-orange-600",
  "from-rose-500 to-red-600",
  "from-cyan-500 to-blue-600",
];

export function getVaultInitialsBg(title: string): string {
  let hash = 0;
  for (let i = 0; i < title.length; i++) {
    hash = (hash * 31 + title.charCodeAt(i)) | 0;
  }
  return INITIALS_GRADIENTS[Math.abs(hash) % INITIALS_GRADIENTS.length];
}

export const FOLDER_GRADIENTS = [
  "from-blue-500/10 via-card/75 to-indigo-500/5 hover:from-blue-500/15 hover:to-indigo-500/10 border-blue-500/20 hover:border-blue-500/40",
  "from-purple-500/10 via-card/75 to-pink-500/5 hover:from-purple-500/15 hover:to-pink-500/10 border-purple-500/20 hover:border-purple-500/40",
  "from-emerald-500/10 via-card/75 to-teal-500/5 hover:from-emerald-500/15 hover:to-teal-500/10 border-emerald-500/20 hover:border-emerald-500/40",
  "from-amber-500/10 via-card/75 to-orange-500/5 hover:from-amber-500/15 hover:to-orange-500/10 border-amber-500/20 hover:border-amber-500/40",
  "from-rose-500/10 via-card/75 to-red-500/5 hover:from-rose-500/15 hover:to-red-500/10 border-rose-500/20 hover:border-rose-500/40",
  "from-cyan-500/10 via-card/75 to-blue-500/5 hover:from-cyan-500/15 hover:to-blue-500/10 border-cyan-500/20 hover:border-cyan-500/40",
];

export const FOLDER_COLORS = [
  {
    text: "text-blue-500",
    bg: "bg-blue-500/10",
    border: "border-blue-500/20",
    hoverBg: "group-hover:bg-blue-500/20",
    hoverText: "group-hover:text-blue-400",
  },
  {
    text: "text-purple-500",
    bg: "bg-purple-500/10",
    border: "border-purple-500/20",
    hoverBg: "group-hover:bg-purple-500/20",
    hoverText: "group-hover:text-purple-400",
  },
  {
    text: "text-emerald-500",
    bg: "bg-emerald-500/10",
    border: "border-emerald-500/20",
    hoverBg: "group-hover:bg-emerald-500/20",
    hoverText: "group-hover:text-emerald-400",
  },
  {
    text: "text-amber-500",
    bg: "bg-amber-500/10",
    border: "border-amber-500/20",
    hoverBg: "group-hover:bg-amber-500/20",
    hoverText: "group-hover:text-amber-400",
  },
  {
    text: "text-rose-500",
    bg: "bg-rose-500/10",
    border: "border-rose-500/20",
    hoverBg: "group-hover:bg-rose-500/20",
    hoverText: "group-hover:text-rose-400",
  },
  {
    text: "text-cyan-500",
    bg: "bg-cyan-500/10",
    border: "border-cyan-500/20",
    hoverBg: "group-hover:bg-cyan-500/20",
    hoverText: "group-hover:text-cyan-400",
  },
];

interface VaultFolderGridProps {
  folders: VaultFolderDto[];
  folderCounts: Record<string, number>;
  personalCount: number;
  currentUserId: string;
  isAdmin: boolean;
  onSelectFolder: (selection: VaultFolderSelection) => void;
  onCreateSubfolder: (parentId: string) => void;
  onEditFolder: (folder: VaultFolderDto) => void;
  onShareFolder: (folder: VaultFolderDto) => void;
  onDeleteFolder: (folder: VaultFolderDto) => void;
}

export function VaultFolderGrid({
  folders,
  folderCounts,
  personalCount,
  currentUserId,
  isAdmin,
  onSelectFolder,
  onCreateSubfolder,
  onEditFolder,
  onShareFolder,
  onDeleteFolder,
}: VaultFolderGridProps) {
  const rootFolders = React.useMemo(() => {
    const idSet = new Set(folders.map((f) => f.id));
    return folders
      .filter((f) => !f.parentId || !idSet.has(f.parentId))
      .sort((a, b) => {
        if (a.isSystem !== b.isSystem) return a.isSystem ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
  }, [folders]);

  return (
    <div className="space-y-4">
      <h2 className="text-sm font-semibold text-muted-foreground">
        Select a Folder to view credentials
      </h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-6">
        {rootFolders.map((folder, index) => {
          const count = folderCounts[folder.id] ?? folder.credentialCount;
          const gradient = FOLDER_GRADIENTS[index % FOLDER_GRADIENTS.length];
          const theme = FOLDER_COLORS[index % FOLDER_COLORS.length];
          const hasEditPermission = folder.permissionLevel === "EDIT";
          const canManageShare = isAdmin || folder.createdById === currentUserId;

          return (
            <Card
              key={folder.id}
              onClick={() => onSelectFolder(folder.id)}
              className={cn(
                "group cursor-pointer border bg-gradient-to-br transition-all duration-300 hover:shadow-md hover:-translate-y-0.5 relative",
                gradient
              )}
            >
              {(hasEditPermission || canManageShare) && (
                <div
                  className="absolute top-4 right-4 z-10"
                  onClick={(e) => e.stopPropagation()}
                >
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 hover:bg-muted rounded-full cursor-pointer"
                        aria-label={`Folder options for ${folder.name}`}
                      >
                        <MoreVertical className="h-4 w-4 text-muted-foreground" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      {canManageShare && (
                        <DropdownMenuItem
                          onClick={() => onShareFolder(folder)}
                          className="cursor-pointer"
                        >
                          <Users className="h-4 w-4 mr-2" /> Share Folder
                        </DropdownMenuItem>
                      )}
                      {hasEditPermission && (
                        <DropdownMenuItem
                          onClick={() => onCreateSubfolder(folder.id)}
                          className="cursor-pointer"
                        >
                          <FolderPlus className="h-4 w-4 mr-2" /> New Subfolder
                        </DropdownMenuItem>
                      )}
                      {hasEditPermission && !folder.isSystem && (
                        <DropdownMenuItem
                          onClick={() => onEditFolder(folder)}
                          className="cursor-pointer"
                        >
                          <Edit className="h-4 w-4 mr-2" /> Rename Folder
                        </DropdownMenuItem>
                      )}
                      {hasEditPermission && !folder.isSystem && (
                        <>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            onClick={() => onDeleteFolder(folder)}
                            className="text-destructive cursor-pointer hover:bg-destructive/10 focus:text-destructive"
                          >
                            <Trash2 className="h-4 w-4 mr-2" /> Delete Folder
                          </DropdownMenuItem>
                        </>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              )}

              <CardContent className="p-6 flex flex-col items-start gap-4">
                <div
                  className={cn(
                    "h-12 w-12 rounded-2xl flex items-center justify-center border shrink-0 transition-colors",
                    theme.bg,
                    theme.border,
                    theme.hoverBg
                  )}
                >
                  <Folder className={cn("h-6 w-6", theme.text)} />
                </div>
                <div className="min-w-0 w-full pr-6">
                  <h3
                    className={cn(
                      "font-semibold text-base text-foreground truncate transition-colors",
                      theme.hoverText
                    )}
                  >
                    {folder.name}
                  </h3>
                  <p className="text-xs text-muted-foreground mt-1">
                    {count} saved {count === 1 ? "account" : "accounts"}
                  </p>
                </div>
              </CardContent>
            </Card>
          );
        })}

        {/* Personal / Unfiled Credentials Folder Card */}
        <Card
          onClick={() => onSelectFolder("PERSONAL")}
          className="group cursor-pointer border bg-gradient-to-br from-slate-500/10 via-card/75 to-zinc-500/5 hover:from-slate-500/15 hover:to-zinc-500/10 border-border/60 hover:border-primary/40 transition-all duration-300 hover:shadow-md hover:-translate-y-0.5 relative"
        >
          <CardContent className="p-6 flex flex-col items-start gap-4">
            <div className="h-12 w-12 rounded-2xl bg-primary/10 flex items-center justify-center border border-primary/20 shrink-0 group-hover:bg-primary/20 transition-colors">
              <ShieldCheck className="h-6 w-6 text-primary" />
            </div>
            <div className="min-w-0 w-full">
              <h3 className="font-semibold text-base text-foreground truncate group-hover:text-primary transition-colors">
                Personal Credentials
              </h3>
              <p className="text-xs text-muted-foreground mt-1">
                {personalCount} saved {personalCount === 1 ? "account" : "accounts"}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

interface VaultSubfolderGridProps {
  subfolders: VaultFolderDto[];
  folderCounts: Record<string, number>;
  currentUserId: string;
  isAdmin: boolean;
  onSelectFolder: (folderId: string) => void;
  onCreateSubfolder: (parentId: string) => void;
  onEditFolder: (folder: VaultFolderDto) => void;
  onShareFolder: (folder: VaultFolderDto) => void;
  onDeleteFolder: (folder: VaultFolderDto) => void;
}

export function VaultSubfolderGrid({
  subfolders,
  folderCounts,
  currentUserId,
  isAdmin,
  onSelectFolder,
  onCreateSubfolder,
  onEditFolder,
  onShareFolder,
  onDeleteFolder,
}: VaultSubfolderGridProps) {
  if (subfolders.length === 0) return null;

  return (
    <div className="space-y-3 pb-2 border-b border-border/40">
      <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
        Subfolders
      </h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
        {subfolders.map((folder, index) => {
          const count = folderCounts[folder.id] ?? folder.credentialCount;
          const gradient = FOLDER_GRADIENTS[index % FOLDER_GRADIENTS.length];
          const theme = FOLDER_COLORS[index % FOLDER_COLORS.length];
          const hasEditPermission = folder.permissionLevel === "EDIT";
          const canManageShare = isAdmin || folder.createdById === currentUserId;

          return (
            <Card
              key={folder.id}
              onClick={() => onSelectFolder(folder.id)}
              className={cn(
                "group cursor-pointer border bg-gradient-to-br transition-all duration-300 hover:shadow-md hover:-translate-y-0.5 relative",
                gradient
              )}
            >
              {(hasEditPermission || canManageShare) && (
                <div
                  className="absolute top-3 right-3 z-10"
                  onClick={(e) => e.stopPropagation()}
                >
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 hover:bg-muted rounded-full cursor-pointer"
                        aria-label={`Subfolder options for ${folder.name}`}
                      >
                        <MoreVertical className="h-3.5 w-3.5 text-muted-foreground" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      {canManageShare && (
                        <DropdownMenuItem
                          onClick={() => onShareFolder(folder)}
                          className="cursor-pointer"
                        >
                          <Users className="h-4 w-4 mr-2" /> Share Folder
                        </DropdownMenuItem>
                      )}
                      {hasEditPermission && (
                        <DropdownMenuItem
                          onClick={() => onCreateSubfolder(folder.id)}
                          className="cursor-pointer"
                        >
                          <FolderPlus className="h-4 w-4 mr-2" /> New Subfolder
                        </DropdownMenuItem>
                      )}
                      {hasEditPermission && !folder.isSystem && (
                        <DropdownMenuItem
                          onClick={() => onEditFolder(folder)}
                          className="cursor-pointer"
                        >
                          <Edit className="h-4 w-4 mr-2" /> Rename Folder
                        </DropdownMenuItem>
                      )}
                      {hasEditPermission && !folder.isSystem && (
                        <>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            onClick={() => onDeleteFolder(folder)}
                            className="text-destructive cursor-pointer hover:bg-destructive/10 focus:text-destructive"
                          >
                            <Trash2 className="h-4 w-4 mr-2" /> Delete Folder
                          </DropdownMenuItem>
                        </>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              )}

              <CardContent className="p-4 flex flex-row items-center gap-3">
                <div
                  className={cn(
                    "h-9 w-9 rounded-xl flex items-center justify-center border shrink-0",
                    theme.bg,
                    theme.border
                  )}
                >
                  <Folder className={cn("h-4 w-4", theme.text)} />
                </div>
                <div className="min-w-0 flex-1 pr-4">
                  <h4 className="font-semibold text-sm text-foreground truncate">
                    {folder.name}
                  </h4>
                  <p className="text-[10px] text-muted-foreground mt-0.5">
                    {count} {count === 1 ? "item" : "items"}
                  </p>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
