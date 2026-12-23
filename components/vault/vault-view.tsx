"use client";

import * as React from "react";
import {
  ChevronLeft,
  Folder,
  FolderLock,
  History,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeroBanner } from "@/components/ui/page-banner";
import { SearchClearButton } from "@/components/ui/search-clear-button";
import {
  decryptVaultCredential,
  deleteVaultCredential,
  deleteVaultFolder,
  getVaultWorkspace,
  type VaultCredentialDto,
  type VaultFolderDto,
  type VaultWorkspaceData,
} from "@/app/actions/vault";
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  CredentialCardGrid,
  type RevealedVaultEntry,
} from "./credential-card-grid";
import { CredentialFormSheet } from "./credential-form-sheet";
import {
  FolderFormDialog,
  FolderShareDialog,
  VaultAuditLogSheet,
  VaultQuickViewDialog,
} from "./vault-dialogs";
import {
  getVaultCategoryInfo,
  VAULT_DEFAULT_CATEGORIES,
  VaultFolderGrid,
  VaultSubfolderGrid,
  type VaultFolderSelection,
} from "./vault-folder-sidebar";

interface VaultViewProps {
  initialData: VaultWorkspaceData;
}

type PendingDelete =
  | { kind: "credential"; item: VaultCredentialDto }
  | { kind: "folder"; item: VaultFolderDto };

const AUTO_MASK_SECONDS = 30;

function collectDescendantFolderIds(
  rootId: string,
  folders: VaultFolderDto[]
): Set<string> {
  const result = new Set<string>([rootId]);
  let added = true;
  while (added) {
    added = false;
    for (const f of folders) {
      if (f.parentId && result.has(f.parentId) && !result.has(f.id)) {
        result.add(f.id);
        added = true;
      }
    }
  }
  return result;
}

export function VaultView({ initialData }: VaultViewProps) {
  const [data, setData] = React.useState<VaultWorkspaceData>(initialData);
  const [activeFolder, setActiveFolder] = React.useState<VaultFolderSelection>(null);
  const [search, setSearch] = React.useState("");
  const [categoryFilter, setCategoryFilter] = React.useState("all");

  // Password reveal + 30-second auto-mask shared between Cards and Quick View
  const [revealed, setRevealed] = React.useState<Record<string, RevealedVaultEntry>>({});
  const [decryptLoadingId, setDecryptLoadingId] = React.useState<string | null>(null);
  const [copiedKey, setCopiedKey] = React.useState<string | null>(null);

  // Modals & Drawers
  const [credSheetOpen, setCredSheetOpen] = React.useState(false);
  const [editingCred, setEditingCred] = React.useState<VaultCredentialDto | null>(null);
  const [quickViewId, setQuickViewId] = React.useState<string | null>(null);

  const [folderDialogOpen, setFolderDialogOpen] = React.useState(false);
  const [editingFolder, setEditingFolder] = React.useState<VaultFolderDto | null>(null);
  const [defaultParentId, setDefaultParentId] = React.useState<string | null>(null);

  const [sharingFolder, setSharingFolder] = React.useState<VaultFolderDto | null>(null);
  const [auditSheetOpen, setAuditSheetOpen] = React.useState(false);

  const [pendingDelete, setPendingDelete] = React.useState<PendingDelete | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  // 30s auto-mask timer clears plaintext passwords from memory
  const revealedCount = Object.keys(revealed).length;
  React.useEffect(() => {
    if (revealedCount === 0) return;
    const timer = window.setInterval(() => {
      setRevealed((prev) => {
        const next: Record<string, RevealedVaultEntry> = {};
        let changed = false;
        for (const [id, entry] of Object.entries(prev)) {
          if (entry.secondsLeft <= 1) {
            changed = true;
          } else {
            next[id] = { ...entry, secondsLeft: entry.secondsLeft - 1 };
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [revealedCount]);

  const refreshWorkspace = React.useCallback(async () => {
    const res = await getVaultWorkspace();
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    setData(res.data);
  }, []);

  const handleToggleReveal = React.useCallback(
    async (cred: VaultCredentialDto) => {
      if (revealed[cred.id]) {
        setRevealed((prev) => {
          const next = { ...prev };
          delete next[cred.id];
          return next;
        });
        return;
      }

      setDecryptLoadingId(cred.id);
      try {
        const res = await decryptVaultCredential({
          credentialId: cred.id,
          action: "view",
        });
        if (!res.ok) {
          toast.error(res.error);
          return;
        }
        setRevealed((prev) => ({
          ...prev,
          [cred.id]: { password: res.data.password, secondsLeft: AUTO_MASK_SECONDS },
        }));
      } finally {
        setDecryptLoadingId(null);
      }
    },
    [revealed]
  );

  const handleCopyPassword = React.useCallback(
    async (cred: VaultCredentialDto) => {
      const mark = (key: string) => {
        setCopiedKey(key);
        window.setTimeout(() => {
          setCopiedKey((prev) => (prev === key ? null : prev));
        }, 1800);
      };

      const existing = revealed[cred.id]?.password;
      if (existing) {
        try {
          await navigator.clipboard.writeText(existing);
          mark(`pwd:${cred.id}`);
          toast.success("Password copied!");
        } catch {
          toast.error("Clipboard copy blocked by browser");
        }
        return;
      }

      setDecryptLoadingId(cred.id);
      try {
        const res = await decryptVaultCredential({
          credentialId: cred.id,
          action: "copy",
        });
        if (!res.ok) {
          toast.error(res.error);
          return;
        }
        await navigator.clipboard.writeText(res.data.password);
        mark(`pwd:${cred.id}`);
        toast.success("Password copied!");
      } catch {
        toast.error("Clipboard copy blocked by browser");
      } finally {
        setDecryptLoadingId(null);
      }
    },
    [revealed]
  );

  // Recursive folder credential counts (exact v1 behavior)
  const folderCounts = React.useMemo(() => {
    const counts: Record<string, number> = {};
    for (const folder of data.folders) {
      const subtreeIds = collectDescendantFolderIds(folder.id, data.folders);
      let total = 0;
      for (const cred of data.credentials) {
        if (cred.folderId && subtreeIds.has(cred.folderId)) {
          total += 1;
        }
      }
      counts[folder.id] = total;
    }
    return counts;
  }, [data.folders, data.credentials]);

  const personalCount = React.useMemo(
    () => data.credentials.filter((c) => c.folderId === null).length,
    [data.credentials]
  );

  const allCategories = React.useMemo(() => {
    const set = new Set<string>(VAULT_DEFAULT_CATEGORIES.map((c) => c.value));
    for (const c of data.credentials) {
      if (c.category) set.add(c.category.toLowerCase());
    }
    return Array.from(set);
  }, [data.credentials]);

  const folderAncestry = React.useMemo(() => {
    if (!activeFolder || activeFolder === "PERSONAL") return [];
    const path: VaultFolderDto[] = [];
    const seen = new Set<string>();
    let curr = data.folders.find((f) => f.id === activeFolder);
    while (curr && !seen.has(curr.id)) {
      seen.add(curr.id);
      path.unshift(curr);
      curr = curr.parentId
        ? data.folders.find((f) => f.id === curr!.parentId)
        : undefined;
    }
    return path;
  }, [activeFolder, data.folders]);

  const subfolders = React.useMemo(() => {
    if (!activeFolder || activeFolder === "PERSONAL") return [];
    return data.folders
      .filter((f) => f.parentId === activeFolder)
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [activeFolder, data.folders]);

  const activeFolderObj = React.useMemo(
    () =>
      activeFolder && activeFolder !== "PERSONAL"
        ? data.folders.find((f) => f.id === activeFolder) ?? null
        : null,
    [activeFolder, data.folders]
  );

  const trimmedQuery = search.trim().toLowerCase();

  const filteredCredentials = React.useMemo(() => {
    let subset = data.credentials;

    if (trimmedQuery) {
      subset = subset.filter(
        (c) =>
          c.title.toLowerCase().includes(trimmedQuery) ||
          (c.username ?? "").toLowerCase().includes(trimmedQuery) ||
          (c.url ?? "").toLowerCase().includes(trimmedQuery) ||
          (c.folderName ?? "").toLowerCase().includes(trimmedQuery) ||
          (c.notes ?? "").toLowerCase().includes(trimmedQuery) ||
          c.category.toLowerCase().includes(trimmedQuery)
      );
    } else if (activeFolder === "PERSONAL") {
      subset = subset.filter((c) => c.folderId === null);
    } else if (activeFolder) {
      subset = subset.filter((c) => c.folderId === activeFolder);
    }

    if (categoryFilter !== "all") {
      subset = subset.filter((c) => c.category.toLowerCase() === categoryFilter);
    }

    return subset;
  }, [data.credentials, trimmedQuery, activeFolder, categoryFilter]);

  const quickViewCred = React.useMemo(
    () =>
      quickViewId ? data.credentials.find((c) => c.id === quickViewId) ?? null : null,
    [data.credentials, quickViewId]
  );

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      const res =
        pendingDelete.kind === "credential"
          ? await deleteVaultCredential(pendingDelete.item.id)
          : await deleteVaultFolder(pendingDelete.item.id);

      if (!res.ok) {
        toast.error(res.error);
        return;
      }

      if (pendingDelete.kind === "folder" && activeFolder === pendingDelete.item.id) {
        setActiveFolder(pendingDelete.item.parentId ?? null);
      }
      if (pendingDelete.kind === "credential" && quickViewId === pendingDelete.item.id) {
        setQuickViewId(null);
      }

      toast.success(
        pendingDelete.kind === "credential" ? "Credential deleted" : "Folder deleted"
      );
      setPendingDelete(null);
      await refreshWorkspace();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4 animate-fade-in">
      <PageHeroBanner
        icon={<FolderLock className="h-5 w-5" />}
        title="Vault"
        description="Secure storage for credentials."
        actions={
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:justify-end items-stretch sm:items-center gap-2 w-full sm:w-auto">
            <div className="relative w-full sm:w-56 xl:w-64">
              <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search across all folders..."
                className="h-10 rounded-xl pl-9 pr-9 bg-background/80 border-border/60 shadow-sm text-sm"
              />
              {search && <SearchClearButton onClick={() => setSearch("")} />}
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <Button
                type="button"
                onClick={() => {
                  setEditingCred(null);
                  setCredSheetOpen(true);
                }}
                className="flex items-center justify-center gap-1.5 flex-1 sm:flex-none h-10 px-3.5 rounded-xl text-xs sm:text-sm font-semibold gradient-primary text-primary-foreground shadow-elegant hover:opacity-95 transition-all cursor-pointer whitespace-nowrap"
              >
                <Plus className="h-4 w-4" /> Add Credential
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setEditingFolder(null);
                  setDefaultParentId(
                    activeFolderObj?.permissionLevel === "EDIT" ? activeFolderObj.id : null
                  );
                  setFolderDialogOpen(true);
                }}
                className="flex items-center justify-center gap-1.5 flex-1 sm:flex-none h-10 px-3.5 rounded-xl text-xs sm:text-sm cursor-pointer whitespace-nowrap border-emerald-500/20 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20 hover:text-emerald-700 dark:hover:text-emerald-300 hover:border-emerald-500/30 transition-colors"
              >
                <Folder className="h-4 w-4 text-emerald-500" /> Create Folder
              </Button>
              {data.isAdmin && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setAuditSheetOpen(true);
                    void refreshWorkspace();
                  }}
                  className="flex items-center justify-center gap-1.5 w-full sm:w-auto h-10 px-3.5 rounded-xl text-xs sm:text-sm cursor-pointer whitespace-nowrap bg-background/70"
                >
                  <History className="h-4 w-4" /> Audit Logs
                </Button>
              )}
            </div>
          </div>
        }
      />

      {/* Category Filter Bar (shown inside folder or search results) */}
      {(activeFolder !== null || trimmedQuery.length > 0) && (
        <div className="flex items-center justify-end">
          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger className="w-full sm:w-[180px] h-10 rounded-xl bg-card/70 border-border/60 cursor-pointer">
              <SelectValue placeholder="All Categories" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Categories</SelectItem>
              {allCategories.map((cat) => (
                <SelectItem key={cat} value={cat}>
                  {getVaultCategoryInfo(cat).label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      {/* Main Content: Search Overlay vs Root Folders Grid vs Drill-Down */}
      {trimmedQuery.length > 0 ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-muted-foreground">
              Search Results for &ldquo;{search.trim()}&rdquo; ({filteredCredentials.length}{" "}
              found)
            </h3>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 text-xs cursor-pointer text-primary"
              onClick={() => {
                setSearch("");
                setCategoryFilter("all");
              }}
            >
              Clear Search
            </Button>
          </div>

          <CredentialCardGrid
            credentials={filteredCredentials}
            revealed={revealed}
            loadingId={decryptLoadingId}
            copiedKey={copiedKey}
            showFolderBadge
            emptySubtitle="No credentials matched your search query."
            onToggleReveal={(c) => void handleToggleReveal(c)}
            onCopyPassword={(c) => void handleCopyPassword(c)}
            onQuickView={(c) => setQuickViewId(c.id)}
            onEdit={(c) => {
              setEditingCred(c);
              setCredSheetOpen(true);
            }}
            onDelete={(c) => setPendingDelete({ kind: "credential", item: c })}
          />
        </div>
      ) : activeFolder === null ? (
        <VaultFolderGrid
          folders={data.folders}
          folderCounts={folderCounts}
          personalCount={personalCount}
          currentUserId={data.currentUserId}
          isAdmin={data.isAdmin}
          onSelectFolder={(sel) => {
            setActiveFolder(sel);
            setCategoryFilter("all");
          }}
          onCreateSubfolder={(parentId) => {
            setEditingFolder(null);
            setDefaultParentId(parentId);
            setFolderDialogOpen(true);
          }}
          onEditFolder={(folder) => {
            setEditingFolder(folder);
            setDefaultParentId(folder.parentId);
            setFolderDialogOpen(true);
          }}
          onShareFolder={(folder) => setSharingFolder(folder)}
          onDeleteFolder={(folder) => setPendingDelete({ kind: "folder", item: folder })}
        />
      ) : (
        <div className="space-y-6">
          {/* v1 Drill-Down Breadcrumb Header */}
          <div className="flex items-center gap-3 border-b border-border/40 pb-4">
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => {
                if (activeFolderObj?.parentId) {
                  setActiveFolder(activeFolderObj.parentId);
                } else {
                  setActiveFolder(null);
                  setCategoryFilter("all");
                }
              }}
              className="h-9 w-9 rounded-xl cursor-pointer shrink-0"
              aria-label="Go back"
            >
              <ChevronLeft className="h-5 w-5" />
            </Button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-medium flex-wrap">
                <button
                  type="button"
                  className="hover:underline cursor-pointer"
                  onClick={() => {
                    setActiveFolder(null);
                    setCategoryFilter("all");
                  }}
                >
                  Vault
                </button>
                <span>/</span>
                <button
                  type="button"
                  className="hover:underline cursor-pointer"
                  onClick={() => {
                    setActiveFolder(null);
                    setCategoryFilter("all");
                  }}
                >
                  Folders
                </button>
                {activeFolder === "PERSONAL" ? (
                  <span className="flex items-center gap-1.5">
                    <span>/</span>
                    <span className="text-foreground font-semibold">
                      Personal Credentials
                    </span>
                  </span>
                ) : (
                  folderAncestry.map((f, i) => (
                    <span key={f.id} className="flex items-center gap-1.5">
                      <span>/</span>
                      <button
                        type="button"
                        className={
                          i === folderAncestry.length - 1
                            ? "text-foreground font-semibold"
                            : "hover:underline cursor-pointer"
                        }
                        onClick={() => {
                          if (i < folderAncestry.length - 1) {
                            setActiveFolder(f.id);
                          }
                        }}
                      >
                        {f.name}
                      </button>
                    </span>
                  ))
                )}
              </div>
              <h2 className="text-xl font-bold tracking-tight text-foreground mt-0.5 truncate">
                {activeFolder === "PERSONAL"
                  ? "Personal Credentials"
                  : activeFolderObj?.name ?? "Folder"}
              </h2>
            </div>
            <Badge variant="secondary" className="ml-2 font-mono h-6 flex items-center shrink-0">
              {filteredCredentials.length}{" "}
              {filteredCredentials.length === 1 ? "item" : "items"}
            </Badge>
          </div>

          {/* Subfolders Grid */}
          <VaultSubfolderGrid
            subfolders={subfolders}
            folderCounts={folderCounts}
            currentUserId={data.currentUserId}
            isAdmin={data.isAdmin}
            onSelectFolder={(folderId) => {
              setActiveFolder(folderId);
              setCategoryFilter("all");
            }}
            onCreateSubfolder={(parentId) => {
              setEditingFolder(null);
              setDefaultParentId(parentId);
              setFolderDialogOpen(true);
            }}
            onEditFolder={(folder) => {
              setEditingFolder(folder);
              setDefaultParentId(folder.parentId);
              setFolderDialogOpen(true);
            }}
            onShareFolder={(folder) => setSharingFolder(folder)}
            onDeleteFolder={(folder) => setPendingDelete({ kind: "folder", item: folder })}
          />

          {/* Credentials Cards Grid */}
          <CredentialCardGrid
            credentials={filteredCredentials}
            revealed={revealed}
            loadingId={decryptLoadingId}
            copiedKey={copiedKey}
            emptySubtitle={
              categoryFilter !== "all"
                ? "No credentials match the selected category filter."
                : "No passwords stored in this folder yet."
            }
            onToggleReveal={(c) => void handleToggleReveal(c)}
            onCopyPassword={(c) => void handleCopyPassword(c)}
            onQuickView={(c) => setQuickViewId(c.id)}
            onEdit={(c) => {
              setEditingCred(c);
              setCredSheetOpen(true);
            }}
            onDelete={(c) => setPendingDelete({ kind: "credential", item: c })}
          />
        </div>
      )}

      {/* Drawers & Modals */}
      <CredentialFormSheet
        open={credSheetOpen}
        onOpenChange={setCredSheetOpen}
        editing={editingCred}
        defaultFolderId={
          activeFolderObj?.permissionLevel === "EDIT" ? activeFolderObj.id : null
        }
        folders={data.folders}
        existingCategories={allCategories}
        onSaved={() => void refreshWorkspace()}
      />

      <VaultQuickViewDialog
        open={quickViewCred !== null}
        onOpenChange={(open) => {
          if (!open) setQuickViewId(null);
        }}
        credential={quickViewCred}
        folders={data.folders}
        staffOptions={data.staffOptions}
        revealed={quickViewCred ? revealed[quickViewCred.id] : undefined}
        loadingDecrypt={
          quickViewCred !== null && decryptLoadingId === quickViewCred.id
        }
        copiedKey={copiedKey}
        onToggleReveal={(c) => void handleToggleReveal(c)}
        onCopyPassword={(c) => void handleCopyPassword(c)}
        onSaved={() => void refreshWorkspace()}
      />

      <FolderFormDialog
        open={folderDialogOpen}
        onOpenChange={setFolderDialogOpen}
        editing={editingFolder}
        defaultParentId={defaultParentId}
        folders={data.folders}
        clients={data.clientOptions}
        onSaved={() => void refreshWorkspace()}
      />

      <FolderShareDialog
        open={sharingFolder !== null}
        onOpenChange={(open) => {
          if (!open) setSharingFolder(null);
        }}
        folder={sharingFolder}
        staffOptions={data.staffOptions}
        onSaved={() => void refreshWorkspace()}
      />

      {data.isAdmin && (
        <VaultAuditLogSheet
          open={auditSheetOpen}
          onOpenChange={setAuditSheetOpen}
          logs={data.auditLogs}
        />
      )}

      {/* v1 Rounded-3xl Delete Confirmation AlertDialog */}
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
              {pendingDelete?.kind === "folder"
                ? "Delete Folder?"
                : "Delete Credential?"}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-sm leading-relaxed mt-2 text-muted-foreground">
              {pendingDelete?.kind === "folder" ? (
                <>
                  Are you sure you want to delete the folder{" "}
                  <span className="font-semibold text-foreground">
                    &ldquo;{pendingDelete.item.name}&rdquo;
                  </span>
                  ? Folders must be empty before deletion. This action cannot be undone.
                </>
              ) : pendingDelete?.kind === "credential" ? (
                <>
                  Are you sure you want to delete the credential card{" "}
                  <span className="font-semibold text-foreground">
                    &ldquo;{pendingDelete.item.title}&rdquo;
                  </span>
                  ? This action will be recorded in the audit log and cannot be undone.
                </>
              ) : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="mt-4 gap-2">
            <AlertDialogCancel disabled={deleting} className="cursor-pointer rounded-xl">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDelete}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90 cursor-pointer rounded-xl"
            >
              {deleting ? "Deleting..." : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
