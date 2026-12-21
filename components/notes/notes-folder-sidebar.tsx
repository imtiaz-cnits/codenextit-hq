"use client";

import * as React from "react";
import {
  Edit,
  Folder,
  FolderPlus,
  MoreVertical,
  Pin,
  Share2,
  Star,
  Trash2,
} from "lucide-react";
import type { NoteFolderDto } from "@/app/actions/notes";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

interface NotesFolderGridProps {
  folders: NoteFolderDto[];
  folderNoteCounts: Record<string, number>;
  currentUserId: string;
  isAdmin: boolean;
  highlightCardStyle?: boolean;
  onOpenFolder: (folderId: string) => void;
  onCreateSubfolder: (parentId: string) => void;
  onEditFolder: (folder: NoteFolderDto) => void;
  onShareFolder: (folder: NoteFolderDto) => void;
  onDeleteFolder: (folder: NoteFolderDto) => void;
}

export function NotesFolderGrid({
  folders,
  folderNoteCounts,
  currentUserId,
  isAdmin,
  highlightCardStyle = false,
  onOpenFolder,
  onCreateSubfolder,
  onEditFolder,
  onShareFolder,
  onDeleteFolder,
}: NotesFolderGridProps) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {folders.map((folder) => {
        const count = folderNoteCounts[folder.id] ?? folder.noteCount;
        const canEdit = folder.permissionLevel === "EDIT";
        const canManageShare = isAdmin || folder.createdById === currentUserId || canEdit;

        return (
          <Card
            key={folder.id}
            className={cn(
              "group relative flex items-center justify-between p-3 rounded-2xl border transition-all duration-200 overflow-hidden cnit-glow-surface",
              highlightCardStyle
                ? "bg-card/75 border-primary/15 hover:shadow-md hover:border-primary/40"
                : "border-primary/12 hover:border-primary/40 bg-card/75 hover:bg-muted/10"
            )}
          >
            <div
              role="button"
              tabIndex={0}
              onClick={() => onOpenFolder(folder.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onOpenFolder(folder.id);
                }
              }}
              className="flex items-center gap-3 flex-1 min-w-0 cursor-pointer"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary group-hover:bg-primary/20 transition-colors">
                <Folder className="h-4 w-4" />
              </div>
              <div className="flex flex-col min-w-0 pr-8">
                <span className="font-semibold text-sm truncate group-hover:text-primary transition-colors flex items-center gap-1.5">
                  <span className="truncate">{folder.name}</span>
                  {folder.isFavorite && (
                    <Star className="h-3 w-3 text-yellow-500 fill-yellow-500 shrink-0" />
                  )}
                  {folder.isPinned && (
                    <Pin className="h-3 w-3 text-primary fill-primary shrink-0" />
                  )}
                </span>
                <span className="text-[10px] text-muted-foreground font-medium truncate">
                  {folder.clientName ?? "Personal / Internal"} • {count}{" "}
                  {count === 1 ? "note" : "notes"}
                </span>
              </div>
            </div>

            {/* Desktop hover quick-action pill (exact v1 aesthetic) */}
            {(canEdit || canManageShare) && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="hidden md:flex items-center gap-0.5 absolute right-2 top-1/2 -translate-y-1/2 bg-card/95 border border-border/40 pl-1.5 pr-1 py-1 rounded-xl opacity-0 group-hover:opacity-100 pointer-events-none group-hover:pointer-events-auto transition-all duration-200 shadow-lg z-10"
              >
                {canManageShare && (
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7 rounded-lg hover:bg-muted cursor-pointer text-muted-foreground/80 hover:text-foreground"
                    onClick={() => onShareFolder(folder)}
                    title="Share Folder"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                  </Button>
                )}
                {canEdit && (
                  <>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 rounded-lg hover:bg-muted cursor-pointer text-muted-foreground/80 hover:text-foreground"
                      onClick={() => onCreateSubfolder(folder.id)}
                      title="New Subfolder"
                    >
                      <FolderPlus className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 rounded-lg hover:bg-muted cursor-pointer text-muted-foreground/80 hover:text-foreground"
                      onClick={() => onEditFolder(folder)}
                      title="Rename / Move Folder"
                    >
                      <Edit className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 rounded-lg text-destructive hover:bg-destructive/10 hover:text-destructive cursor-pointer"
                      onClick={() => onDeleteFolder(folder)}
                      title="Delete Folder"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </>
                )}
              </div>
            )}

            {/* Mobile dropdown actions */}
            {(canEdit || canManageShare) && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="md:hidden flex items-center shrink-0"
              >
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 rounded-lg hover:bg-muted cursor-pointer text-muted-foreground/80 hover:text-foreground"
                      title="Folder actions"
                    >
                      <MoreVertical className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    align="end"
                    className="w-[170px] rounded-xl p-1 shadow-lg bg-card border border-border/60 z-30"
                  >
                    {canManageShare && (
                      <DropdownMenuItem
                        onClick={() => onShareFolder(folder)}
                        className="text-xs cursor-pointer rounded-lg flex items-center gap-2"
                      >
                        <Share2 className="h-3.5 w-3.5" /> Share Folder
                      </DropdownMenuItem>
                    )}
                    {canEdit && (
                      <>
                        <DropdownMenuItem
                          onClick={() => onCreateSubfolder(folder.id)}
                          className="text-xs cursor-pointer rounded-lg flex items-center gap-2"
                        >
                          <FolderPlus className="h-3.5 w-3.5" /> New Subfolder
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() => onEditFolder(folder)}
                          className="text-xs cursor-pointer rounded-lg flex items-center gap-2"
                        >
                          <Edit className="h-3.5 w-3.5" /> Rename / Move
                        </DropdownMenuItem>
                        <DropdownMenuSeparator className="my-1" />
                        <DropdownMenuItem
                          onClick={() => onDeleteFolder(folder)}
                          className="text-xs text-destructive focus:text-destructive focus:bg-destructive/10 cursor-pointer rounded-lg flex items-center gap-2 font-semibold"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Delete Folder
                        </DropdownMenuItem>
                      </>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            )}
          </Card>
        );
      })}
    </div>
  );
}
