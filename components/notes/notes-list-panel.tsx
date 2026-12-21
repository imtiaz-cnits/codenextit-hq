"use client";

import * as React from "react";
import {
  ExternalLink,
  FileText,
  Folder,
  MoreVertical,
  Pin,
  Share2,
  Star,
  Trash2,
} from "lucide-react";
import type { NoteDto } from "@/app/actions/notes";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

interface NotesDocumentGridProps {
  notes: NoteDto[];
  currentUserId: string;
  isAdmin: boolean;
  onOpenNote: (note: NoteDto) => void;
  onTogglePin: (note: NoteDto) => void;
  onToggleFavorite: (note: NoteDto) => void;
  onMoveNote: (note: NoteDto) => void;
  onShareNote: (note: NoteDto) => void;
  onDeleteNote: (note: NoteDto) => void;
}

export function NotesDocumentGrid({
  notes,
  currentUserId,
  isAdmin,
  onOpenNote,
  onTogglePin,
  onToggleFavorite,
  onMoveNote,
  onShareNote,
  onDeleteNote,
}: NotesDocumentGridProps) {
  return (
    <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-7">
      {notes.map((note) => {
        const isOwned = note.createdById === currentUserId;
        const canEdit = note.permissionLevel === "EDIT";
        const canManage = isOwned || isAdmin || canEdit;

        return (
          <div
            key={note.id}
            role="button"
            tabIndex={0}
            onClick={() => onOpenNote(note)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onOpenNote(note);
              }
            }}
            className="group relative flex flex-col justify-between p-3.5 rounded-2xl border border-primary/12 hover:border-primary/35 bg-card/75 cnit-glow-surface hover:shadow-elegant transition-all duration-200 cursor-pointer min-h-[135px]"
          >
            {/* Top Row: Document Icon + Quick Pin/Star + Menu */}
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary shrink-0">
                <FileText className="h-4 w-4" />
              </div>

              <div className="flex-1" />

              {canEdit && (
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onToggleFavorite(note);
                    }}
                    className={cn(
                      "h-7 w-7 rounded-lg hover:bg-muted cursor-pointer flex items-center justify-center transition-all text-muted-foreground/60 hover:text-yellow-500",
                      note.isFavorite
                        ? "text-yellow-500 opacity-100"
                        : "opacity-0 group-hover:opacity-100"
                    )}
                    title={
                      note.isFavorite ? "Remove from favorites" : "Add to favorites"
                    }
                  >
                    <Star
                      className={cn(
                        "h-3.5 w-3.5",
                        note.isFavorite && "fill-yellow-500 text-yellow-500"
                      )}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onTogglePin(note);
                    }}
                    className={cn(
                      "h-7 w-7 rounded-lg hover:bg-muted cursor-pointer flex items-center justify-center transition-all text-muted-foreground/60 hover:text-primary",
                      note.isPinned
                        ? "text-primary opacity-100"
                        : "opacity-0 group-hover:opacity-100"
                    )}
                    title={note.isPinned ? "Unpin note" : "Pin note to top"}
                  >
                    <Pin
                      className={cn(
                        "h-3.5 w-3.5",
                        note.isPinned && "fill-primary text-primary"
                      )}
                    />
                  </button>
                </div>
              )}

              {canManage && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="opacity-0 group-hover:opacity-100 transition-opacity duration-150 shrink-0"
                >
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 rounded-lg hover:bg-muted cursor-pointer text-muted-foreground/80 hover:text-foreground"
                        title="Document actions"
                      >
                        <MoreVertical className="h-3.5 w-3.5" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent
                      align="end"
                      className="w-[168px] rounded-xl p-1 shadow-lg bg-card border border-border/60 z-30"
                    >
                      {canEdit && (
                        <>
                          <DropdownMenuItem
                            onClick={() => onTogglePin(note)}
                            className="text-xs cursor-pointer rounded-lg flex items-center gap-2"
                          >
                            <Pin className="h-3.5 w-3.5" />
                            {note.isPinned ? "Unpin Note" : "Pin Note"}
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => onToggleFavorite(note)}
                            className="text-xs cursor-pointer rounded-lg flex items-center gap-2"
                          >
                            <Star className="h-3.5 w-3.5" />
                            {note.isFavorite ? "Unfavorite Note" : "Favorite Note"}
                          </DropdownMenuItem>
                          <DropdownMenuSeparator className="my-1" />
                          <DropdownMenuItem
                            onClick={() => onShareNote(note)}
                            className="text-xs cursor-pointer rounded-lg flex items-center gap-2"
                          >
                            <Share2 className="h-3.5 w-3.5" /> Share Access
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => onMoveNote(note)}
                            className="text-xs cursor-pointer rounded-lg flex items-center gap-2"
                          >
                            <ExternalLink className="h-3.5 w-3.5" /> Move Document
                          </DropdownMenuItem>
                          <DropdownMenuSeparator className="my-1" />
                          <DropdownMenuItem
                            onClick={() => onDeleteNote(note)}
                            className="text-xs text-destructive focus:text-destructive focus:bg-destructive/10 cursor-pointer rounded-lg flex items-center gap-2 font-semibold"
                          >
                            <Trash2 className="h-3.5 w-3.5" /> Delete Document
                          </DropdownMenuItem>
                        </>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              )}
            </div>

            {/* Middle: Document Title */}
            <div className="mt-2.5 flex-1 min-w-0">
              <h3 className="font-semibold text-xs leading-snug text-foreground group-hover:text-primary transition-colors line-clamp-2">
                {note.title.trim() || "Untitled Note"}
              </h3>
            </div>

            {/* Bottom: Updated Timestamp + Folder Chip */}
            <div className="mt-4 pt-2 border-t border-border/20 flex items-center justify-between text-[10px] text-muted-foreground shrink-0 select-none gap-1.5">
              <span className="truncate">{formatDate(note.updatedAt)}</span>
              {note.folderName && (
                <span
                  className="flex items-center gap-0.5 text-primary max-w-[55%] truncate"
                  title={note.folderName}
                >
                  <Folder className="h-2.5 w-2.5 shrink-0" />
                  <span className="truncate font-semibold">{note.folderName}</span>
                </span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
