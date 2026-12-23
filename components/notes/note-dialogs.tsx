"use client";

import * as React from "react";
import { SharePermissionLevel } from "@prisma/client";
import { ExternalLink, FileText, Folder, KeyRound, Loader2, Search, Users } from "lucide-react";
import { toast } from "sonner";
import {
  createNote,
  createNoteFolder,
  updateNote,
  updateNoteFolder,
  updateNoteFolderSharing,
  updateNoteSharing,
  type NoteDto,
  type NoteFolderDto,
  type NoteVaultEmbedOption,
} from "@/app/actions/notes";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

// ---------------------------------------------------------------------------
// 1. Create Document Dialog (v1 New Document Modal)
// ---------------------------------------------------------------------------

interface NoteCreateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultFolderId: string | null;
  defaultClientId: string | null;
  folders: NoteFolderDto[];
  clients: Array<{ id: string; companyName: string }>;
  onCreated: (noteId: string) => void;
}

export function NoteCreateDialog({
  open,
  onOpenChange,
  defaultFolderId,
  defaultClientId,
  folders,
  clients,
  onCreated,
}: NoteCreateDialogProps) {
  const [title, setTitle] = React.useState("");
  const [clientId, setClientId] = React.useState("__NONE__");
  const [folderId, setFolderId] = React.useState("__ROOT__");
  const [creating, setCreating] = React.useState(false);

  const editableFolders = React.useMemo(
    () => folders.filter((f) => f.permissionLevel === "EDIT"),
    [folders]
  );

  React.useEffect(() => {
    if (!open) return;
    setTitle("");
    setClientId(defaultClientId ?? "__NONE__");
    setFolderId(defaultFolderId ?? "__ROOT__");
  }, [open, defaultFolderId, defaultClientId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await createNote({
        title: title.trim() || "Untitled Document",
        content: "<p></p>",
        folderId: folderId === "__ROOT__" ? null : folderId,
        clientId: clientId === "__NONE__" ? null : clientId,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Document created");
      onOpenChange(false);
      onCreated(res.data.id);
    } finally {
      setCreating(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[440px] bg-card/95 border border-border/60 rounded-3xl shadow-xl backdrop-blur-md p-5">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-primary" /> Create New Document
          </DialogTitle>
          <DialogDescription>
            Give your specification or meeting note a title and optional folder location.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3 pt-1">
          <div className="space-y-1.5">
            <Label htmlFor="new-doc-title" className="text-xs">
              Document Title
            </Label>
            <Input
              id="new-doc-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Q2 Product Architecture Spec"
              required
              autoFocus
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="new-doc-client" className="text-xs">
              Client Category (Optional)
            </Label>
            <Select value={clientId} onValueChange={setClientId}>
              <SelectTrigger id="new-doc-client" className="cursor-pointer">
                <SelectValue placeholder="Internal / Personal" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__NONE__">Internal / Personal</SelectItem>
                {clients.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.companyName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="new-doc-folder" className="text-xs">
              Folder Location (Optional)
            </Label>
            <Select value={folderId} onValueChange={setFolderId}>
              <SelectTrigger id="new-doc-folder" className="cursor-pointer">
                <SelectValue placeholder="Root Directory" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__ROOT__">Root Directory (No Folder)</SelectItem>
                {editableFolders.map((f) => (
                  <SelectItem key={f.id} value={f.id}>
                    {f.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <DialogFooter className="pt-2 gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={creating}
              className="rounded-xl cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={creating}
              className="gradient-primary rounded-xl cursor-pointer"
            >
              {creating ? (
                <Loader2 className="h-4 w-4 animate-spin mr-1" />
              ) : (
                "Create & Open"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// 2. Move Document Dialog
// ---------------------------------------------------------------------------

interface NoteMoveDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  note: NoteDto | null;
  folders: NoteFolderDto[];
  clients: Array<{ id: string; companyName: string }>;
  onSaved: () => void;
}

export function NoteMoveDialog({
  open,
  onOpenChange,
  note,
  folders,
  clients,
  onSaved,
}: NoteMoveDialogProps) {
  const [clientId, setClientId] = React.useState("__NONE__");
  const [folderId, setFolderId] = React.useState("__ROOT__");
  const [saving, setSaving] = React.useState(false);

  const editableFolders = React.useMemo(
    () => folders.filter((f) => f.permissionLevel === "EDIT"),
    [folders]
  );

  React.useEffect(() => {
    if (!open || !note) return;
    setClientId(note.clientId ?? "__NONE__");
    setFolderId(note.folderId ?? "__ROOT__");
  }, [open, note]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!note) return;
    setSaving(true);
    try {
      const res = await updateNote({
        id: note.id,
        folderId: folderId === "__ROOT__" ? null : folderId,
        clientId: clientId === "__NONE__" ? null : clientId,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Document moved");
      onOpenChange(false);
      onSaved();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[420px] bg-card/95 border border-border/60 rounded-3xl shadow-xl backdrop-blur-md p-5">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ExternalLink className="h-5 w-5 text-primary" /> Move Document
          </DialogTitle>
          <DialogDescription>
            Relocate &ldquo;{note?.title}&rdquo; to a different client category or folder.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3 pt-1">
          <div className="space-y-1.5">
            <Label htmlFor="move-doc-client" className="text-xs">
              Client Folder
            </Label>
            <Select value={clientId} onValueChange={setClientId}>
              <SelectTrigger id="move-doc-client" className="cursor-pointer">
                <SelectValue placeholder="Internal / Personal" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__NONE__">Internal / Personal</SelectItem>
                {clients.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.companyName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="move-doc-folder" className="text-xs">
              Subfolder
            </Label>
            <Select value={folderId} onValueChange={setFolderId}>
              <SelectTrigger id="move-doc-folder" className="cursor-pointer">
                <SelectValue placeholder="Root Folder" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__ROOT__">Root Folder</SelectItem>
                {editableFolders.map((f) => (
                  <SelectItem key={f.id} value={f.id}>
                    {f.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <DialogFooter className="pt-2 gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={saving}
              className="rounded-xl cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={saving}
              className="rounded-xl cursor-pointer"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : "Move Document"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// 3. Folder Create / Edit Dialog
// ---------------------------------------------------------------------------

interface NoteFolderFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: NoteFolderDto | null;
  defaultParentId: string | null;
  defaultClientId?: string | null;
  folders: NoteFolderDto[];
  clients: Array<{ id: string; companyName: string }>;
  onSaved: () => void;
}

export function NoteFolderFormDialog({
  open,
  onOpenChange,
  editing,
  defaultParentId,
  defaultClientId = null,
  folders,
  clients,
  onSaved,
}: NoteFolderFormDialogProps) {
  const [name, setName] = React.useState("");
  const [parentId, setParentId] = React.useState("__ROOT__");
  const [clientId, setClientId] = React.useState("__NONE__");
  const [saving, setSaving] = React.useState(false);

  const parentCandidates = React.useMemo(
    () =>
      folders.filter(
        (f) => f.permissionLevel === "EDIT" && (!editing || f.id !== editing.id)
      ),
    [folders, editing]
  );

  React.useEffect(() => {
    if (!open) return;
    if (editing) {
      setName(editing.name);
      setParentId(editing.parentId ?? "__ROOT__");
      setClientId(editing.clientId ?? "__NONE__");
    } else {
      setName("");
      setParentId(defaultParentId ?? "__ROOT__");
      setClientId(defaultClientId ?? "__NONE__");
    }
  }, [open, editing, defaultParentId, defaultClientId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        parentId: parentId === "__ROOT__" ? null : parentId,
        clientId: clientId === "__NONE__" ? null : clientId,
      };
      const res = editing
        ? await updateNoteFolder({ ...payload, id: editing.id })
        : await createNoteFolder(payload);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(editing ? "Folder updated" : "Folder created");
      onOpenChange(false);
      onSaved();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[420px] bg-card/95 border border-border/60 rounded-3xl shadow-xl backdrop-blur-md p-5">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Folder className="h-5 w-5 text-primary" />
            {editing ? "Rename / Move Folder" : "New Note Folder"}
          </DialogTitle>
          <DialogDescription>
            Group SOPs, meeting notes, and project specs into nested notebooks.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3 pt-1">
          <div className="space-y-1.5">
            <Label htmlFor="nf-name" className="text-xs">
              Folder Name
            </Label>
            <Input
              id="nf-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Engineering SOPs or Client Briefs"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="nf-parent" className="text-xs">
              Parent Folder
            </Label>
            <Select value={parentId} onValueChange={setParentId}>
              <SelectTrigger id="nf-parent" className="cursor-pointer">
                <SelectValue placeholder="Top-level root" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__ROOT__">Top-Level (Root)</SelectItem>
                {parentCandidates.map((f) => (
                  <SelectItem key={f.id} value={f.id}>
                    {f.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="nf-client" className="text-xs">
              Link to Client (Optional)
            </Label>
            <Select value={clientId} onValueChange={setClientId}>
              <SelectTrigger id="nf-client" className="cursor-pointer">
                <SelectValue placeholder="Optional client link" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__NONE__">Internal / General</SelectItem>
                {clients.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.companyName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <DialogFooter className="pt-2 gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={saving}
              className="rounded-xl cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={saving}
              className="rounded-xl cursor-pointer"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin mr-1" />
              ) : editing ? (
                "Save Folder"
              ) : (
                "Create Folder"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// 4. Shared Staff Picker Dialog (for Note OR Folder)
// ---------------------------------------------------------------------------

interface NoteShareDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  target:
    | { kind: "note"; item: NoteDto }
    | { kind: "folder"; item: NoteFolderDto }
    | null;
  staffOptions: Array<{ id: string; name: string; email: string }>;
  onSaved: () => void;
}

export function NoteShareDialog({
  open,
  onOpenChange,
  target,
  staffOptions,
  onSaved,
}: NoteShareDialogProps) {
  const [selected, setSelected] = React.useState<Record<string, SharePermissionLevel>>({});
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (!open || !target) return;
    const init: Record<string, SharePermissionLevel> = {};
    for (const s of target.item.sharedWith) {
      init[s.userId] = s.permissionLevel;
    }
    setSelected(init);
  }, [open, target]);

  const toggleStaff = (userId: string, checked: boolean) => {
    setSelected((prev) => {
      const next = { ...prev };
      if (checked) next[userId] = next[userId] ?? SharePermissionLevel.VIEW;
      else delete next[userId];
      return next;
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!target) return;
    setSaving(true);
    try {
      const shares = Object.entries(selected).map(([userId, permissionLevel]) => ({
        userId,
        permissionLevel,
      }));
      const res =
        target.kind === "note"
          ? await updateNoteSharing({ noteId: target.item.id, shares })
          : await updateNoteFolderSharing({ folderId: target.item.id, shares });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Sharing permissions updated");
      onOpenChange(false);
      onSaved();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[460px] bg-card/95 border border-border/60 rounded-3xl shadow-xl backdrop-blur-md p-5">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Users className="h-5 w-5 text-primary" />
            Share {target?.kind === "folder" ? "Folder" : "Document"}:{" "}
            <span className="truncate">
              {target?.kind === "folder" ? target.item.name : target?.item.title}
            </span>
          </DialogTitle>
          <DialogDescription>
            Choose which team members can view or edit this{" "}
            {target?.kind === "folder" ? "folder and its documents" : "document"}.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSave} className="space-y-3 pt-1">
          <div className="max-h-72 overflow-y-auto space-y-2 border border-border/40 rounded-2xl p-2.5 bg-muted/20">
            {staffOptions.map((staff) => {
              const level = selected[staff.id];
              const isChecked = Boolean(level);
              return (
                <div
                  key={staff.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-border/40 bg-background px-3 py-2"
                >
                  <label className="flex items-center gap-2.5 min-w-0 cursor-pointer flex-1">
                    <Checkbox
                      checked={isChecked}
                      onCheckedChange={(c) => toggleStaff(staff.id, Boolean(c))}
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-medium truncate">{staff.name}</div>
                      <div className="text-[11px] text-muted-foreground truncate">
                        {staff.email}
                      </div>
                    </div>
                  </label>
                  {isChecked && (
                    <Select
                      value={level}
                      onValueChange={(v) =>
                        setSelected((prev) => ({
                          ...prev,
                          [staff.id]: v as SharePermissionLevel,
                        }))
                      }
                    >
                      <SelectTrigger className="h-8 w-24 text-xs cursor-pointer">
                        <SelectValue placeholder="Access" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={SharePermissionLevel.VIEW}>View</SelectItem>
                        <SelectItem value={SharePermissionLevel.EDIT}>Edit</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                </div>
              );
            })}
          </div>

          <DialogFooter className="pt-2 gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={saving}
              className="rounded-xl cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={saving}
              className="rounded-xl cursor-pointer"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin mr-1" />
              ) : (
                "Save Sharing"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// 5. Vault Credential Quick-Embed Picker Dialog
// ---------------------------------------------------------------------------

interface VaultEmbedDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  options: NoteVaultEmbedOption[];
  onPick: (item: NoteVaultEmbedOption) => void;
}

export function VaultEmbedDialog({
  open,
  onOpenChange,
  options,
  onPick,
}: VaultEmbedDialogProps) {
  const [query, setQuery] = React.useState("");

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.title.toLowerCase().includes(q) ||
        (o.username ?? "").toLowerCase().includes(q) ||
        (o.folderName ?? "").toLowerCase().includes(q) ||
        o.category.toLowerCase().includes(q)
    );
  }, [options, query]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[460px] bg-card/95 border border-border/60 rounded-3xl shadow-xl backdrop-blur-md p-5">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-amber-500" /> Embed Vault Reference
          </DialogTitle>
          <DialogDescription>
            Insert a secure reference card to a Vault credential (passwords remain
            encrypted in Vault).
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 pt-1">
          <div className="relative">
            <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search vault credentials..."
              className="pl-9 h-10 rounded-xl"
            />
          </div>

          <div className="max-h-72 overflow-y-auto space-y-1.5 pr-1">
            {filtered.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-8">
                No matching Vault credentials found.
              </p>
            ) : (
              filtered.map((item) => (
                <Button
                  key={item.id}
                  type="button"
                  variant="outline"
                  className="w-full h-auto justify-between py-2.5 px-3 text-left rounded-xl cursor-pointer"
                  onClick={() => {
                    onPick(item);
                    onOpenChange(false);
                  }}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5 font-medium text-sm">
                      <KeyRound className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                      <span className="truncate">{item.title}</span>
                    </div>
                    <div className="text-xs text-muted-foreground truncate">
                      {item.username ?? "No username"} • {item.folderName ?? "Personal"}
                    </div>
                  </div>
                  <Badge
                    variant="secondary"
                    className="capitalize text-[10px] shrink-0 ml-2"
                  >
                    {item.category.replace(/_/g, " ")}
                  </Badge>
                </Button>
              ))
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
