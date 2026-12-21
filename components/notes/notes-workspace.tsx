"use client";

import * as React from "react";
import {
  ArrowLeft,
  ChevronRight,
  FileText,
  FolderPlus,
  HardDrive,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Star,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  deleteNote,
  deleteNoteFolder,
  getNotesWorkspace,
  toggleNoteFavorite,
  toggleNotePin,
  type NoteDto,
  type NoteFolderDto,
  type NotesWorkspaceData,
} from "@/app/actions/notes";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PageHeroBanner } from "@/components/ui/page-banner";
import { SearchClearButton } from "@/components/ui/search-clear-button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  NoteCreateDialog,
  NoteFolderFormDialog,
  NoteMoveDialog,
  NoteShareDialog,
} from "./note-dialogs";
import { NoteEditorPanel } from "./note-editor-panel";
import { NotesFolderGrid } from "./notes-folder-sidebar";
import { NotesDocumentGrid } from "./notes-list-panel";

interface NotesWorkspaceProps {
  initialData: NotesWorkspaceData;
}

type PendingDelete =
  | { kind: "note"; item: NoteDto }
  | { kind: "folder"; item: NoteFolderDto };

type ShareTarget =
  | { kind: "note"; item: NoteDto }
  | { kind: "folder"; item: NoteFolderDto };

function collectFolderSubtree(rootId: string, folders: NoteFolderDto[]): Set<string> {
  const ids = new Set<string>([rootId]);
  let added = true;
  while (added) {
    added = false;
    for (const f of folders) {
      if (f.parentId && ids.has(f.parentId) && !ids.has(f.id)) {
        ids.add(f.id);
        added = true;
      }
    }
  }
  return ids;
}

export function NotesWorkspace({ initialData }: NotesWorkspaceProps) {
  const [data, setData] = React.useState<NotesWorkspaceData>(initialData);

  // Two-mode v1 navigation: null = Google Drive Dashboard, string = Google Docs A4 Editor
  const [activeNoteId, setActiveNoteId] = React.useState<string | null>(null);
  const [activeFolderId, setActiveFolderId] = React.useState<string | null>(null);

  // Filters matching v1 Drive Dashboard
  const [searchQuery, setSearchQuery] = React.useState("");
  const [clientFilter, setClientFilter] = React.useState("all");
  const [scopeFilter, setScopeFilter] = React.useState<"all" | "mine" | "shared">("all");
  const [showFiltersMobile, setShowFiltersMobile] = React.useState(false);
  const [isFoldersExpanded, setIsFoldersExpanded] = React.useState(false);
  const [visibleNotesCount, setVisibleNotesCount] = React.useState(21);
  const [refreshing, setRefreshing] = React.useState(false);

  // Dialogs
  const [createDocOpen, setCreateDocOpen] = React.useState(false);
  const [folderDialogOpen, setFolderDialogOpen] = React.useState(false);
  const [editingFolder, setEditingFolder] = React.useState<NoteFolderDto | null>(null);
  const [defaultParentId, setDefaultParentId] = React.useState<string | null>(null);
  const [movingNote, setMovingNote] = React.useState<NoteDto | null>(null);
  const [shareTarget, setShareTarget] = React.useState<ShareTarget | null>(null);
  const [pendingDelete, setPendingDelete] = React.useState<PendingDelete | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  const refreshWorkspace = React.useCallback(async (selectNoteId?: string) => {
    setRefreshing(true);
    try {
      const res = await getNotesWorkspace();
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setData(res.data);
      if (selectNoteId) {
        setActiveNoteId(selectNoteId);
      }
    } finally {
      setRefreshing(false);
    }
  }, []);

  const activeNote = React.useMemo(
    () => (activeNoteId ? data.notes.find((n) => n.id === activeNoteId) ?? null : null),
    [data.notes, activeNoteId]
  );

  // Recursive note counts per folder
  const folderNoteCounts = React.useMemo(() => {
    const counts: Record<string, number> = {};
    for (const folder of data.folders) {
      const subtree = collectFolderSubtree(folder.id, data.folders);
      let total = 0;
      for (const note of data.notes) {
        if (note.folderId && subtree.has(note.folderId)) {
          total += 1;
        }
      }
      counts[folder.id] = total;
    }
    return counts;
  }, [data.folders, data.notes]);

  const folderBreadcrumbs = React.useMemo(() => {
    if (!activeFolderId) return [];
    const trail: NoteFolderDto[] = [];
    const seen = new Set<string>();
    let curr = data.folders.find((f) => f.id === activeFolderId);
    while (curr && !seen.has(curr.id)) {
      seen.add(curr.id);
      trail.unshift(curr);
      curr = curr.parentId
        ? data.folders.find((f) => f.id === curr!.parentId)
        : undefined;
    }
    return trail;
  }, [activeFolderId, data.folders]);

  const trimmedQuery = searchQuery.trim().toLowerCase();

  // Scope + Client filter helper for folders
  const filteredFolders = React.useMemo(() => {
    let list = data.folders;

    if (scopeFilter === "mine") {
      list = list.filter((f) => f.createdById === data.currentUserId);
    } else if (scopeFilter === "shared") {
      list = list.filter((f) => f.createdById !== data.currentUserId);
    }

    if (trimmedQuery) {
      return list
        .filter(
          (f) =>
            f.name.toLowerCase().includes(trimmedQuery) ||
            (f.clientName ?? "").toLowerCase().includes(trimmedQuery)
        )
        .sort((a, b) => a.name.localeCompare(b.name));
    }

    if (activeFolderId !== null) {
      return list
        .filter((f) => f.parentId === activeFolderId)
        .sort((a, b) => a.name.localeCompare(b.name));
    }

    const folderIdSet = new Set(data.folders.map((f) => f.id));
    let roots = list.filter((f) => !f.parentId || !folderIdSet.has(f.parentId));

    if (clientFilter === "internal") {
      roots = roots.filter((f) => f.clientId === null);
    } else if (clientFilter !== "all") {
      roots = roots.filter((f) => f.clientId === clientFilter);
    }

    return roots.sort((a, b) => a.name.localeCompare(b.name));
  }, [
    data.folders,
    data.currentUserId,
    scopeFilter,
    trimmedQuery,
    activeFolderId,
    clientFilter,
  ]);

  // Scope + Client + Folder filter for notes
  const filteredNotes = React.useMemo(() => {
    let list = data.notes;

    if (scopeFilter === "mine") {
      list = list.filter((n) => n.createdById === data.currentUserId);
    } else if (scopeFilter === "shared") {
      list = list.filter((n) => n.createdById !== data.currentUserId);
    }

    if (trimmedQuery) {
      return list.filter(
        (n) =>
          n.title.toLowerCase().includes(trimmedQuery) ||
          (n.folderName ?? "").toLowerCase().includes(trimmedQuery) ||
          (n.clientName ?? "").toLowerCase().includes(trimmedQuery)
      );
    }

    if (activeFolderId !== null) {
      return list.filter((n) => n.folderId === activeFolderId);
    }

    // Root view: show folder-less (root) notes matching client filter
    let rootNotes = list.filter((n) => n.folderId === null);
    if (clientFilter === "internal") {
      rootNotes = rootNotes.filter((n) => n.clientId === null);
    } else if (clientFilter !== "all") {
      rootNotes = rootNotes.filter((n) => n.clientId === clientFilter);
    }
    return rootNotes;
  }, [
    data.notes,
    data.currentUserId,
    scopeFilter,
    trimmedQuery,
    activeFolderId,
    clientFilter,
  ]);

  const pinnedFolders = React.useMemo(
    () => data.folders.filter((f) => f.isPinned || f.isFavorite),
    [data.folders]
  );

  const pinnedNotes = React.useMemo(
    () => data.notes.filter((n) => n.isPinned || n.isFavorite),
    [data.notes]
  );

  const visibleFolders = isFoldersExpanded
    ? filteredFolders
    : filteredFolders.slice(0, 12);

  const handleNoteSavedLocally = React.useCallback(
    (noteId: string, patch: Partial<NoteDto>) => {
      setData((prev) => ({
        ...prev,
        notes: prev.notes.map((n) => (n.id === noteId ? { ...n, ...patch } : n)),
      }));
    },
    []
  );

  const handleTogglePin = async (note: NoteDto) => {
    const next = !note.isPinned;
    const res = await toggleNotePin(note.id, next);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    handleNoteSavedLocally(note.id, { isPinned: next });
  };

  const handleToggleFavorite = async (note: NoteDto) => {
    const next = !note.isFavorite;
    const res = await toggleNoteFavorite(note.id, next);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    handleNoteSavedLocally(note.id, { isFavorite: next });
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      const res =
        pendingDelete.kind === "note"
          ? await deleteNote(pendingDelete.item.id)
          : await deleteNoteFolder(pendingDelete.item.id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      if (pendingDelete.kind === "note" && activeNoteId === pendingDelete.item.id) {
        setActiveNoteId(null);
      }
      if (pendingDelete.kind === "folder" && activeFolderId === pendingDelete.item.id) {
        setActiveFolderId(pendingDelete.item.parentId ?? null);
      }
      toast.success(
        pendingDelete.kind === "note" ? "Document deleted" : "Folder deleted"
      );
      setPendingDelete(null);
      await refreshWorkspace();
    } finally {
      setDeleting(false);
    }
  };

  const activeFolderObj = activeFolderId
    ? data.folders.find((f) => f.id === activeFolderId) ?? null
    : null;

  const defaultClientForNew =
    activeFolderObj?.clientId ??
    (clientFilter !== "all" && clientFilter !== "internal" ? clientFilter : null);

  return (
    <div className="space-y-4 animate-fade-in">
      {activeNote ? (
        <NoteEditorPanel
          note={activeNote}
          folders={data.folders}
          clients={data.clientOptions}
          vaultOptions={data.vaultOptions}
          onBack={() => setActiveNoteId(null)}
          onSaved={handleNoteSavedLocally}
          onShare={(n) => setShareTarget({ kind: "note", item: n })}
          onDelete={(n) => setPendingDelete({ kind: "note", item: n })}
        />
      ) : (
        <>
          <PageHeroBanner
            icon={<FileText className="h-5 w-5" />}
            title="Notes"
            description="Create secure document folders client-wise and collaborate on rich-text specification files."
            actions={
              <>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setEditingFolder(null);
                    setDefaultParentId(activeFolderId);
                    setFolderDialogOpen(true);
                  }}
                  className="h-10 px-3.5 rounded-xl border-primary/25 bg-primary/[0.06] text-primary hover:bg-primary/15 hover:text-primary font-medium gap-2 cursor-pointer shrink-0"
                >
                  <FolderPlus className="h-4 w-4" /> New Folder
                </Button>
                <Button
                  type="button"
                  onClick={() => setCreateDocOpen(true)}
                  className="gradient-primary text-primary-foreground shadow-elegant hover:opacity-95 transition-all h-10 px-4 rounded-xl font-semibold gap-2 cursor-pointer shrink-0"
                >
                  <Plus className="h-4 w-4" /> New Document
                </Button>
              </>
            }
          />

          {/* Rounded Search & Filters Bar */}
          <div className="flex flex-col gap-3 md:flex-row md:items-center bg-card/70 border border-primary/12 cnit-glow-surface p-2 rounded-2xl">
            <div className="flex items-center gap-2 flex-1 w-full">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search notes globally by title..."
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setVisibleNotesCount(21);
                  }}
                  className="h-10 rounded-xl pl-9 pr-9 bg-background/80 border-border/60 shadow-sm w-full"
                />
                {searchQuery && (
                  <SearchClearButton
                    onClick={() => {
                      setSearchQuery("");
                      setVisibleNotesCount(21);
                    }}
                  />
                )}
              </div>
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => setShowFiltersMobile((v) => !v)}
                className={cn(
                  "md:hidden h-10 w-10 shrink-0 rounded-xl cursor-pointer border border-border/80 bg-background hover:bg-muted/50",
                  showFiltersMobile && "bg-primary/10 text-primary border-primary/30"
                )}
                title="Toggle Filters"
              >
                <SlidersHorizontal className="h-4 w-4" />
              </Button>
            </div>

            <div
              className={cn(
                "flex-wrap items-center gap-3 w-full md:w-auto",
                showFiltersMobile ? "flex" : "hidden",
                "md:flex"
              )}
            >
              {activeFolderId === null && (
                <Select value={clientFilter} onValueChange={setClientFilter}>
                  <SelectTrigger className="w-full md:w-[220px] bg-background border border-border/80 rounded-xl cursor-pointer shadow-none h-10">
                    <SelectValue placeholder="All Clients / Categories" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Clients / Categories</SelectItem>
                    <SelectItem value="internal">Internal & Personal</SelectItem>
                    {data.clientOptions.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.companyName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              <Select
                value={scopeFilter}
                onValueChange={(v) =>
                  setScopeFilter(v as "all" | "mine" | "shared")
                }
              >
                <SelectTrigger className="w-full md:w-[190px] bg-background border border-border/80 rounded-xl cursor-pointer shadow-none h-10">
                  <SelectValue placeholder="Scope" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Shared / Owned</SelectItem>
                  <SelectItem value="mine">My Notes</SelectItem>
                  <SelectItem value="shared">Shared with me</SelectItem>
                </SelectContent>
              </Select>

              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => void refreshWorkspace()}
                disabled={refreshing}
                className="h-10 w-10 shrink-0 rounded-xl cursor-pointer border border-border/80 bg-background hover:bg-muted/50 text-foreground"
                title="Refresh notes list"
              >
                <RefreshCw className={cn("h-4 w-4", refreshing && "animate-spin")} />
              </Button>
            </div>
          </div>

          {/* Subfolder Breadcrumb Bar */}
          {activeFolderId !== null && !trimmedQuery && (
            <div className="flex items-center justify-between gap-4 p-2.5 bg-muted/20 rounded-xl select-none">
              <div className="flex items-center gap-1.5 text-xs font-medium flex-wrap min-w-0">
                <button
                  type="button"
                  onClick={() => setActiveFolderId(null)}
                  className="inline-flex items-center gap-1.5 text-muted-foreground hover:text-primary cursor-pointer"
                >
                  <HardDrive className="h-3.5 w-3.5" />
                  Notes (Root)
                </button>
                {folderBreadcrumbs.map((f, idx) => (
                  <span key={f.id} className="inline-flex items-center gap-1.5">
                    <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
                    <button
                      type="button"
                      onClick={() => setActiveFolderId(f.id)}
                      className={cn(
                        "cursor-pointer truncate max-w-[180px]",
                        idx === folderBreadcrumbs.length - 1
                          ? "text-foreground font-semibold"
                          : "text-muted-foreground hover:text-primary"
                      )}
                    >
                      {f.name}
                    </button>
                  </span>
                ))}
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setActiveFolderId(null)}
                className="h-7 text-xs rounded-lg text-primary hover:bg-primary/5 cursor-pointer font-medium shrink-0"
              >
                <ArrowLeft className="h-3 w-3 mr-1" /> Back to Root
              </Button>
            </div>
          )}

          {/* MAIN CONTENT: Search Results vs Root Dashboard vs Subfolder Detail */}
          {trimmedQuery ? (
            <div className="space-y-8">
              {/* Matching Folders */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-muted-foreground/80 uppercase tracking-wider">
                    Folders ({filteredFolders.length})
                  </h2>
                  {filteredFolders.length > 12 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setIsFoldersExpanded((v) => !v)}
                      className="h-7 text-xs font-semibold text-primary hover:bg-primary/5 rounded-lg cursor-pointer"
                    >
                      {isFoldersExpanded ? "Show Less" : "View All"}
                    </Button>
                  )}
                </div>
                {filteredFolders.length === 0 ? (
                  <div className="text-xs text-muted-foreground italic py-3 bg-muted/10 rounded-xl px-4 border border-dashed border-border/40">
                    No folders match your search query.
                  </div>
                ) : (
                  <NotesFolderGrid
                    folders={visibleFolders}
                    folderNoteCounts={folderNoteCounts}
                    currentUserId={data.currentUserId}
                    isAdmin={data.isAdmin}
                    onOpenFolder={(id) => {
                      setSearchQuery("");
                      setActiveFolderId(id);
                    }}
                    onCreateSubfolder={(pid) => {
                      setEditingFolder(null);
                      setDefaultParentId(pid);
                      setFolderDialogOpen(true);
                    }}
                    onEditFolder={(folder) => {
                      setEditingFolder(folder);
                      setDefaultParentId(folder.parentId);
                      setFolderDialogOpen(true);
                    }}
                    onShareFolder={(folder) =>
                      setShareTarget({ kind: "folder", item: folder })
                    }
                    onDeleteFolder={(folder) =>
                      setPendingDelete({ kind: "folder", item: folder })
                    }
                  />
                )}
              </div>

              {/* Matching Documents */}
              <div className="space-y-3">
                <h2 className="text-sm font-bold text-muted-foreground/80 uppercase tracking-wider">
                  Documents ({filteredNotes.length})
                </h2>
                {filteredNotes.length === 0 ? (
                  <Card className="border border-border/80 bg-muted/5 rounded-3xl py-12 flex flex-col items-center justify-center text-center">
                    <div className="h-10 w-10 rounded-xl bg-muted flex items-center justify-center mb-3 text-muted-foreground/60">
                      <FileText className="h-5 w-5" />
                    </div>
                    <h3 className="font-semibold text-sm">
                      No matching documents found
                    </h3>
                    <p className="text-muted-foreground text-xs mt-1">
                      No documents match your search query.
                    </p>
                  </Card>
                ) : (
                  <>
                    <NotesDocumentGrid
                      notes={filteredNotes.slice(0, visibleNotesCount)}
                      currentUserId={data.currentUserId}
                      isAdmin={data.isAdmin}
                      onOpenNote={(n) => setActiveNoteId(n.id)}
                      onTogglePin={(n) => void handleTogglePin(n)}
                      onToggleFavorite={(n) => void handleToggleFavorite(n)}
                      onMoveNote={(n) => setMovingNote(n)}
                      onShareNote={(n) => setShareTarget({ kind: "note", item: n })}
                      onDeleteNote={(n) => setPendingDelete({ kind: "note", item: n })}
                    />
                    {filteredNotes.length > visibleNotesCount && (
                      <div className="flex justify-center pt-4">
                        <Button
                          type="button"
                          onClick={() => setVisibleNotesCount((prev) => prev + 21)}
                          variant="outline"
                          className="rounded-xl border-border/60 hover:bg-muted/50 font-semibold gap-1.5 px-6 cursor-pointer"
                        >
                          <RefreshCw className="h-4 w-4 text-muted-foreground" /> Load
                          More Documents
                        </Button>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          ) : activeFolderId === null ? (
            <div className="space-y-8">
              {/* v1 Favorites & Pinned Container Card */}
              {(pinnedFolders.length > 0 || pinnedNotes.length > 0) && (
                <Card className="bg-card/45 border-border/50 shadow-sm p-4 md:p-6 space-y-6 rounded-2xl">
                  <div className="flex items-center gap-2">
                    <Star className="h-4 w-4 text-yellow-500 fill-yellow-500" />
                    <h2 className="text-sm font-bold text-foreground uppercase tracking-wider">
                      Favorites & Pinned
                    </h2>
                  </div>

                  <div className="space-y-6">
                    {pinnedFolders.length > 0 && (
                      <div className="space-y-3">
                        <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                          Folders
                        </h3>
                        <NotesFolderGrid
                          folders={pinnedFolders}
                          folderNoteCounts={folderNoteCounts}
                          currentUserId={data.currentUserId}
                          isAdmin={data.isAdmin}
                          highlightCardStyle
                          onOpenFolder={setActiveFolderId}
                          onCreateSubfolder={(pid) => {
                            setEditingFolder(null);
                            setDefaultParentId(pid);
                            setFolderDialogOpen(true);
                          }}
                          onEditFolder={(folder) => {
                            setEditingFolder(folder);
                            setDefaultParentId(folder.parentId);
                            setFolderDialogOpen(true);
                          }}
                          onShareFolder={(folder) =>
                            setShareTarget({ kind: "folder", item: folder })
                          }
                          onDeleteFolder={(folder) =>
                            setPendingDelete({ kind: "folder", item: folder })
                          }
                        />
                      </div>
                    )}

                    {pinnedNotes.length > 0 && (
                      <div className="space-y-3">
                        <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                          Documents
                        </h3>
                        <NotesDocumentGrid
                          notes={pinnedNotes}
                          currentUserId={data.currentUserId}
                          isAdmin={data.isAdmin}
                          onOpenNote={(n) => setActiveNoteId(n.id)}
                          onTogglePin={(n) => void handleTogglePin(n)}
                          onToggleFavorite={(n) => void handleToggleFavorite(n)}
                          onMoveNote={(n) => setMovingNote(n)}
                          onShareNote={(n) => setShareTarget({ kind: "note", item: n })}
                          onDeleteNote={(n) => setPendingDelete({ kind: "note", item: n })}
                        />
                      </div>
                    )}
                  </div>
                </Card>
              )}

              {/* Custom Note Folders Grid */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-muted-foreground/80 uppercase tracking-wider">
                    Folders
                  </h2>
                  {filteredFolders.length > 12 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setIsFoldersExpanded((v) => !v)}
                      className="h-7 text-xs font-semibold text-primary hover:bg-primary/5 rounded-lg cursor-pointer"
                    >
                      {isFoldersExpanded
                        ? "Show Less"
                        : `View All (${filteredFolders.length})`}
                    </Button>
                  )}
                </div>
                {filteredFolders.length === 0 ? (
                  <div className="text-xs text-muted-foreground italic py-3 bg-muted/10 rounded-xl px-4 border border-dashed border-border/40">
                    No custom folders created yet. Click &ldquo;New Folder&rdquo; to set up
                    your directory.
                  </div>
                ) : (
                  <NotesFolderGrid
                    folders={visibleFolders}
                    folderNoteCounts={folderNoteCounts}
                    currentUserId={data.currentUserId}
                    isAdmin={data.isAdmin}
                    onOpenFolder={setActiveFolderId}
                    onCreateSubfolder={(pid) => {
                      setEditingFolder(null);
                      setDefaultParentId(pid);
                      setFolderDialogOpen(true);
                    }}
                    onEditFolder={(folder) => {
                      setEditingFolder(folder);
                      setDefaultParentId(folder.parentId);
                      setFolderDialogOpen(true);
                    }}
                    onShareFolder={(folder) =>
                      setShareTarget({ kind: "folder", item: folder })
                    }
                    onDeleteFolder={(folder) =>
                      setPendingDelete({ kind: "folder", item: folder })
                    }
                  />
                )}
              </div>

              {/* Root Documents Grid */}
              <div className="space-y-3">
                <h2 className="text-sm font-bold text-muted-foreground/80 uppercase tracking-wider">
                  Root Documents
                </h2>
                {filteredNotes.length === 0 ? (
                  <Card className="border border-border/80 bg-muted/5 rounded-3xl py-12 flex flex-col items-center justify-center text-center">
                    <div className="h-10 w-10 rounded-xl bg-muted flex items-center justify-center mb-3 text-muted-foreground/60">
                      <FileText className="h-5 w-5" />
                    </div>
                    <h3 className="font-semibold text-sm">No root notes found</h3>
                    <p className="text-muted-foreground text-xs max-w-[280px] mt-1 leading-relaxed">
                      All notes are filed inside custom folders, or none have been
                      created. Click &ldquo;New Document&rdquo; to begin writing.
                    </p>
                  </Card>
                ) : (
                  <>
                    <NotesDocumentGrid
                      notes={filteredNotes.slice(0, visibleNotesCount)}
                      currentUserId={data.currentUserId}
                      isAdmin={data.isAdmin}
                      onOpenNote={(n) => setActiveNoteId(n.id)}
                      onTogglePin={(n) => void handleTogglePin(n)}
                      onToggleFavorite={(n) => void handleToggleFavorite(n)}
                      onMoveNote={(n) => setMovingNote(n)}
                      onShareNote={(n) => setShareTarget({ kind: "note", item: n })}
                      onDeleteNote={(n) => setPendingDelete({ kind: "note", item: n })}
                    />
                    {filteredNotes.length > visibleNotesCount && (
                      <div className="flex justify-center pt-4">
                        <Button
                          type="button"
                          onClick={() => setVisibleNotesCount((prev) => prev + 21)}
                          variant="outline"
                          className="rounded-xl border-border/60 hover:bg-muted/50 font-semibold gap-1.5 px-6 cursor-pointer"
                        >
                          <RefreshCw className="h-4 w-4 text-muted-foreground" /> Load
                          More Documents
                        </Button>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          ) : (
            // Subfolder Detail View (Google Drive subfolders + documents)
            <div className="space-y-8">
              {filteredFolders.length === 0 && filteredNotes.length === 0 ? (
                <Card className="border border-dashed border-border/60 bg-muted/5 rounded-3xl py-12 flex flex-col items-center justify-center text-center">
                  <div className="h-12 w-12 rounded-2xl bg-muted flex items-center justify-center mb-4 text-muted-foreground/60">
                    <FileText className="h-6 w-6" />
                  </div>
                  <h3 className="font-semibold text-base">Folder is empty</h3>
                  <p className="text-muted-foreground text-xs max-w-[320px] mt-1">
                    No folders or documents created in this subfolder yet. Click
                    &ldquo;New Folder&rdquo; or &ldquo;New Document&rdquo; to add items.
                  </p>
                  <div className="flex gap-3 mt-4">
                    <Button
                      type="button"
                      onClick={() => {
                        setEditingFolder(null);
                        setDefaultParentId(activeFolderId);
                        setFolderDialogOpen(true);
                      }}
                      variant="outline"
                      className="rounded-xl gap-2 cursor-pointer text-xs shrink-0 border-border/60 hover:bg-muted/50"
                    >
                      <FolderPlus className="h-4 w-4" /> New Folder
                    </Button>
                    <Button
                      type="button"
                      onClick={() => setCreateDocOpen(true)}
                      className="gradient-primary rounded-xl gap-2 cursor-pointer text-xs"
                    >
                      <Plus className="h-4 w-4" /> Create Document
                    </Button>
                  </div>
                </Card>
              ) : (
                <>
                  {filteredFolders.length > 0 && (
                    <div className="space-y-3">
                      <h2 className="text-sm font-bold text-muted-foreground/80 uppercase tracking-wider">
                        Folders ({filteredFolders.length})
                      </h2>
                      <NotesFolderGrid
                        folders={filteredFolders}
                        folderNoteCounts={folderNoteCounts}
                        currentUserId={data.currentUserId}
                        isAdmin={data.isAdmin}
                        onOpenFolder={setActiveFolderId}
                        onCreateSubfolder={(pid) => {
                          setEditingFolder(null);
                          setDefaultParentId(pid);
                          setFolderDialogOpen(true);
                        }}
                        onEditFolder={(folder) => {
                          setEditingFolder(folder);
                          setDefaultParentId(folder.parentId);
                          setFolderDialogOpen(true);
                        }}
                        onShareFolder={(folder) =>
                          setShareTarget({ kind: "folder", item: folder })
                        }
                        onDeleteFolder={(folder) =>
                          setPendingDelete({ kind: "folder", item: folder })
                        }
                      />
                    </div>
                  )}

                  {filteredNotes.length > 0 && (
                    <div className="space-y-3">
                      <h2 className="text-sm font-bold text-muted-foreground/80 uppercase tracking-wider">
                        Documents ({filteredNotes.length})
                      </h2>
                      <NotesDocumentGrid
                        notes={filteredNotes.slice(0, visibleNotesCount)}
                        currentUserId={data.currentUserId}
                        isAdmin={data.isAdmin}
                        onOpenNote={(n) => setActiveNoteId(n.id)}
                        onTogglePin={(n) => void handleTogglePin(n)}
                        onToggleFavorite={(n) => void handleToggleFavorite(n)}
                        onMoveNote={(n) => setMovingNote(n)}
                        onShareNote={(n) => setShareTarget({ kind: "note", item: n })}
                        onDeleteNote={(n) => setPendingDelete({ kind: "note", item: n })}
                      />
                      {filteredNotes.length > visibleNotesCount && (
                        <div className="flex justify-center pt-4">
                          <Button
                            type="button"
                            onClick={() => setVisibleNotesCount((prev) => prev + 21)}
                            variant="outline"
                            className="rounded-xl border-border/60 hover:bg-muted/50 font-semibold gap-1.5 px-6 cursor-pointer"
                          >
                            <RefreshCw className="h-4 w-4 text-muted-foreground" /> Load
                            More Documents
                          </Button>
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </>
      )}

      {/* Dialogs */}
      <NoteCreateDialog
        open={createDocOpen}
        onOpenChange={setCreateDocOpen}
        defaultFolderId={activeFolderId}
        defaultClientId={defaultClientForNew}
        folders={data.folders}
        clients={data.clientOptions}
        onCreated={(id) => void refreshWorkspace(id)}
      />

      <NoteMoveDialog
        open={movingNote !== null}
        onOpenChange={(open) => {
          if (!open) setMovingNote(null);
        }}
        note={movingNote}
        folders={data.folders}
        clients={data.clientOptions}
        onSaved={() => void refreshWorkspace()}
      />

      <NoteFolderFormDialog
        open={folderDialogOpen}
        onOpenChange={setFolderDialogOpen}
        editing={editingFolder}
        defaultParentId={defaultParentId}
        defaultClientId={defaultClientForNew}
        folders={data.folders}
        clients={data.clientOptions}
        onSaved={() => void refreshWorkspace()}
      />

      <NoteShareDialog
        open={shareTarget !== null}
        onOpenChange={(open) => {
          if (!open) setShareTarget(null);
        }}
        target={shareTarget}
        staffOptions={data.staffOptions}
        onSaved={() => void refreshWorkspace()}
      />

      <AlertDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null);
        }}
      >
        <AlertDialogContent className="max-w-[420px] bg-card/95 border border-border/60 rounded-3xl shadow-xl backdrop-blur-md p-5">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-destructive">
              <Trash2 className="h-5 w-5 text-destructive" />
              {pendingDelete?.kind === "note" ? "Delete Document?" : "Delete Folder?"}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-sm leading-relaxed mt-2 text-muted-foreground">
              {pendingDelete?.kind === "note" ? (
                <>
                  This will permanently delete{" "}
                  <span className="font-semibold text-foreground">
                    &ldquo;{pendingDelete.item.title}&rdquo;
                  </span>
                  . This action cannot be undone.
                </>
              ) : pendingDelete?.kind === "folder" ? (
                <>
                  This will permanently delete folder{" "}
                  <span className="font-semibold text-foreground">
                    &ldquo;{pendingDelete.item.name}&rdquo;
                  </span>
                  . Folders must be empty first.
                </>
              ) : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="mt-4 gap-2">
            <AlertDialogCancel disabled={deleting} className="rounded-xl cursor-pointer">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDelete}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90 rounded-xl cursor-pointer"
            >
              {deleting ? "Deleting..." : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
