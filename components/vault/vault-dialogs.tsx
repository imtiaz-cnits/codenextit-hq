"use client";

import * as React from "react";
import { SharePermissionLevel } from "@prisma/client";
import { Edit, Folder, History, Loader2, Search, Users } from "lucide-react";
import { toast } from "sonner";
import {
  createVaultFolder,
  updateVaultFolder,
  updateVaultFolderSharing,
  type VaultAuditLogDto,
  type VaultClientOption,
  type VaultFolderDto,
  type VaultStaffOption,
} from "@/app/actions/vault";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetSectionCard,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

export { VaultQuickViewDialog } from "./vault-quick-view-dialog";

// ---------------------------------------------------------------------------
// 1. Folder Create / Edit Dialog
// ---------------------------------------------------------------------------

interface FolderFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: VaultFolderDto | null;
  defaultParentId: string | null;
  folders: VaultFolderDto[];
  clients: VaultClientOption[];
  onSaved: () => void;
}

export function FolderFormDialog({
  open,
  onOpenChange,
  editing,
  defaultParentId,
  folders,
  clients,
  onSaved,
}: FolderFormDialogProps) {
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
      setClientId("__NONE__");
    }
  }, [open, editing, defaultParentId]);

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
        ? await updateVaultFolder({ ...payload, id: editing.id })
        : await createVaultFolder(payload);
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
            {editing ? (
              <Edit className="h-5 w-5 text-primary" />
            ) : (
              <Folder className="h-5 w-5 text-primary" />
            )}
            {editing ? "Rename Folder" : "Create Custom Folder"}
          </DialogTitle>
          <DialogDescription>
            {editing
              ? "Update the name, parent nesting, or optional client link."
              : "Enter a name for the new secure credentials folder."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3 pt-1">
          <div className="space-y-1.5">
            <Label htmlFor="folder-name" className="text-xs">
              Folder Name
            </Label>
            <Input
              id="folder-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Social Accounts, Server IPs"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="folder-parent" className="text-xs">
              Parent Folder (Optional)
            </Label>
            <Select value={parentId} onValueChange={setParentId}>
              <SelectTrigger id="folder-parent" className="cursor-pointer">
                <SelectValue placeholder="None (Root Folder)" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__ROOT__">None (Root Folder)</SelectItem>
                {parentCandidates.map((f) => (
                  <SelectItem key={f.id} value={f.id}>
                    {f.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="folder-client" className="text-xs">
              Link to CRM Client (Optional)
            </Label>
            <Select value={clientId} onValueChange={setClientId}>
              <SelectTrigger id="folder-client" className="cursor-pointer">
                <SelectValue placeholder="Optional client link" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__NONE__">
                  No linked client (Internal / General)
                </SelectItem>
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
// 2. Folder Sharing Dialog (v1 glassmorphic modal)
// ---------------------------------------------------------------------------

interface FolderShareDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  folder: VaultFolderDto | null;
  staffOptions: VaultStaffOption[];
  onSaved: () => void;
}

export function FolderShareDialog({
  open,
  onOpenChange,
  folder,
  staffOptions,
  onSaved,
}: FolderShareDialogProps) {
  const [selected, setSelected] = React.useState<Record<string, SharePermissionLevel>>(
    {}
  );
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (!open || !folder) return;
    const init: Record<string, SharePermissionLevel> = {};
    for (const s of folder.sharedWith) {
      init[s.userId] = s.permissionLevel;
    }
    setSelected(init);
  }, [open, folder]);

  const toggleStaff = (userId: string, checked: boolean) => {
    setSelected((prev) => {
      const next = { ...prev };
      if (checked) {
        next[userId] = next[userId] ?? SharePermissionLevel.VIEW;
      } else {
        delete next[userId];
      }
      return next;
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!folder) return;
    setSaving(true);
    try {
      const shares = Object.entries(selected).map(([userId, permissionLevel]) => ({
        userId,
        permissionLevel,
      }));
      const res = await updateVaultFolderSharing({ folderId: folder.id, shares });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Folder sharing updated");
      onOpenChange(false);
      onSaved();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[500px] max-h-[85vh] flex flex-col bg-card/95 border border-border/60 rounded-3xl shadow-xl backdrop-blur-md p-5">
        <DialogHeader className="shrink-0">
          <DialogTitle className="flex items-center gap-2">
            <Users className="h-5 w-5 text-primary" /> Share Folder: {folder?.name}
          </DialogTitle>
          <DialogDescription>
            Grant other staff members access to view or edit this folder and its
            credentials.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={handleSave}
          className="flex flex-col flex-1 min-h-0 space-y-3 pt-1"
        >
          <div className="flex-1 overflow-y-auto border border-border/40 rounded-2xl p-3 bg-muted/20 space-y-2 max-h-72">
            {staffOptions.length === 0 ? (
              <div className="text-center py-6 text-xs text-muted-foreground italic">
                No active staff profiles found to share with.
              </div>
            ) : (
              staffOptions.map((staff) => {
                if (folder && staff.id === folder.createdById) {
                  return (
                    <div
                      key={staff.id}
                      className="flex items-center justify-between gap-3 p-2 rounded-xl bg-muted/40 border border-border/30 opacity-80"
                    >
                      <span className="text-sm font-medium text-muted-foreground truncate">
                        {staff.name}
                      </span>
                      <Badge
                        variant="outline"
                        className="text-[10px] py-0.5 px-2 font-normal text-emerald-500 border-emerald-500/30 bg-emerald-500/5 shrink-0"
                      >
                        Creator / Owner
                      </Badge>
                    </div>
                  );
                }

                const level = selected[staff.id];
                const isChecked = Boolean(level);
                return (
                  <div
                    key={staff.id}
                    className="flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 hover:bg-muted/30 transition-colors"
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
                          <SelectValue placeholder="Level" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={SharePermissionLevel.VIEW}>View</SelectItem>
                          <SelectItem value={SharePermissionLevel.EDIT}>Edit</SelectItem>
                        </SelectContent>
                      </Select>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <DialogFooter className="pt-2 border-t border-border/20 gap-2 shrink-0">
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
// 3. Admin-Only Decryption Audit Logs Slide-Over Sheet (v1 640px drawer)
// ---------------------------------------------------------------------------

function auditActionBadgeClass(action: string): string {
  const upper = action.toUpperCase();
  if (upper.includes("DELETE")) {
    return "bg-destructive/15 text-destructive border-destructive/30";
  }
  if (upper.includes("COPY") || upper.includes("COPIED")) {
    return "bg-amber-500/10 text-amber-500 border-amber-500/20";
  }
  if (upper.includes("VIEW")) {
    return "bg-blue-500/10 text-blue-500 border-blue-500/20";
  }
  return "bg-emerald-500/10 text-emerald-500 border-emerald-500/20";
}

function formatAuditActionLabel(action: string): string {
  const lower = action.toLowerCase();
  if (lower === "copy") return "Copied";
  if (lower === "view") return "Viewed";
  return action.replace(/_/g, " ");
}

interface VaultAuditLogSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  logs: VaultAuditLogDto[];
}

export function VaultAuditLogSheet({
  open,
  onOpenChange,
  logs,
}: VaultAuditLogSheetProps) {
  const [query, setQuery] = React.useState("");

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter(
      (l) =>
        l.userName.toLowerCase().includes(q) ||
        l.credentialTitle.toLowerCase().includes(q) ||
        l.folderName.toLowerCase().includes(q) ||
        l.action.toLowerCase().includes(q) ||
        (l.ipAddress ?? "").toLowerCase().includes(q)
    );
  }, [logs, query]);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex flex-col h-full p-0 w-full sm:max-w-[660px]">
        <div className="shrink-0">
          <SheetHeader>
            <SheetTitle className="flex items-center gap-2">
              <History className="h-5 w-5" /> Decryption Audit Logs
            </SheetTitle>
            <SheetDescription>
              Recent history showing which staff viewed, copied, or updated secure
              passwords.
            </SheetDescription>
          </SheetHeader>
        </div>

        <div className="flex-1 overflow-y-auto p-[10px] sm:p-4 space-y-[10px] sm:space-y-3.5">
          <SheetSectionCard icon={<Search />} title="Filter Audit History">
            <div className="relative">
              <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter by staff, folder, credential, action..."
                className="pl-9 h-10"
              />
            </div>
          </SheetSectionCard>

          <SheetSectionCard icon={<History />} title={`Activity Logs (${filtered.length})`}>
          {filtered.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground text-sm italic">
              No logs recorded yet.
            </div>
          ) : (
            <>
              <div className="hidden sm:block">
                <Card className="bg-slate-50/40 dark:bg-white/[0.02] border-slate-200/80 dark:border-white/10 shadow-none overflow-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Staff Member</TableHead>
                        <TableHead>Folder</TableHead>
                        <TableHead>Credential</TableHead>
                        <TableHead>Action</TableHead>
                        <TableHead className="text-right">Timestamp</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filtered.map((log) => (
                        <TableRow key={log.id} className="text-xs">
                          <TableCell className="font-medium">{log.userName}</TableCell>
                          <TableCell className="max-w-[120px] truncate">
                            <Badge variant="secondary" className="px-1.5 py-0 font-normal">
                              {log.folderName}
                            </Badge>
                          </TableCell>
                          <TableCell className="max-w-[150px] truncate font-mono text-foreground/80">
                            {log.credentialTitle}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant="outline"
                              className={cn(
                                "capitalize",
                                auditActionBadgeClass(log.action)
                              )}
                            >
                              {formatAuditActionLabel(log.action)}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right text-muted-foreground whitespace-nowrap">
                            {formatDate(log.createdAt)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </Card>
              </div>

              <div className="sm:hidden space-y-2.5">
                {filtered.map((log) => (
                  <Card
                    key={log.id}
                    className="bg-card/75 border border-primary/12 shadow-sm overflow-hidden"
                  >
                    <CardContent className="p-3.5 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="font-medium text-sm truncate">
                          {log.credentialTitle}
                        </div>
                        <Badge
                          variant="outline"
                          className={cn(
                            "capitalize text-[10px]",
                            auditActionBadgeClass(log.action)
                          )}
                        >
                          {formatAuditActionLabel(log.action)}
                        </Badge>
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {log.userName} • {log.folderName}
                      </div>
                      <div className="flex items-center justify-between text-[11px] font-mono text-muted-foreground pt-1 border-t border-border/40">
                        <span>{formatDate(log.createdAt)}</span>
                        <span>{log.ipAddress ?? "—"}</span>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </>
          )}
          </SheetSectionCard>
        </div>
      </SheetContent>
    </Sheet>
  );
}
