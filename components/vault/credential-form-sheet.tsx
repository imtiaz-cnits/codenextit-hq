"use client";

import * as React from "react";
import {
  Eye,
  EyeOff,
  FolderLock,
  KeyRound,
  Paperclip,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  createVaultCredential,
  updateVaultCredential,
  type VaultCredentialDto,
  type VaultFolderDto,
} from "@/app/actions/vault";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
  SheetFooter,
  SheetHeader,
  SheetSectionCard,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import type { VaultCustomField } from "@/lib/vault/access";
import { VAULT_DEFAULT_CATEGORIES } from "./vault-folder-sidebar";

function generateStrongPassword(length = 20): string {
  const chars =
    "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*()-_=+";
  const bytes = new Uint32Array(length);
  window.crypto.getRandomValues(bytes);
  let out = "";
  for (let i = 0; i < length; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

interface CredentialFormSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: VaultCredentialDto | null;
  defaultFolderId: string | null;
  folders: VaultFolderDto[];
  existingCategories: string[];
  onSaved: () => void;
}

export function CredentialFormSheet({
  open,
  onOpenChange,
  editing,
  defaultFolderId,
  folders,
  existingCategories,
  onSaved,
}: CredentialFormSheetProps) {
  const [title, setTitle] = React.useState("");
  const [category, setCategory] = React.useState("hosting");
  const [newCategoryName, setNewCategoryName] = React.useState("");
  const [folderId, setFolderId] = React.useState<string>("__PERSONAL__");
  const [url, setUrl] = React.useState("");
  const [username, setUsername] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [notes, setNotes] = React.useState("");
  const [customFields, setCustomFields] = React.useState<VaultCustomField[]>([]);
  const [attachmentFileId, setAttachmentFileId] = React.useState<string | null>(null);
  const [attachmentFileName, setAttachmentFileName] = React.useState<string | null>(null);
  const [uploading, setUploading] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const editableFolders = React.useMemo(
    () => folders.filter((f) => f.permissionLevel === "EDIT"),
    [folders]
  );

  const customCategories = React.useMemo(() => {
    const defaults = new Set(VAULT_DEFAULT_CATEGORIES.map((c) => c.value));
    const extras = new Set<string>();
    for (const c of existingCategories) {
      const norm = c.trim().toLowerCase();
      if (norm && !defaults.has(norm)) extras.add(norm);
    }
    return Array.from(extras).sort();
  }, [existingCategories]);

  React.useEffect(() => {
    if (!open) return;
    if (editing) {
      setTitle(editing.title);
      setCategory((editing.category || "other").toLowerCase());
      setNewCategoryName("");
      setFolderId(editing.folderId ?? "__PERSONAL__");
      setUrl(editing.url ?? "");
      setUsername(editing.username ?? "");
      setPassword(""); // Blank keeps existing encrypted password intact
      setShowPassword(false);
      setNotes(editing.notes ?? "");
      setCustomFields(editing.customFields.map((cf) => ({ ...cf })));
      setAttachmentFileId(editing.attachmentFileId);
      setAttachmentFileName(editing.attachmentFileName);
    } else {
      setTitle("");
      setCategory("hosting");
      setNewCategoryName("");
      setFolderId(defaultFolderId ?? "__PERSONAL__");
      setUrl("");
      setUsername("");
      setPassword("");
      setShowPassword(false);
      setNotes("");
      setCustomFields([]);
      setAttachmentFileId(null);
      setAttachmentFileName(null);
    }
  }, [open, editing, defaultFolderId]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("scope", "VAULT_ATTACHMENT");
      if (editing?.id) {
        formData.append("entityId", editing.id);
      }
      const res = await fetch("/api/files/upload", {
        method: "POST",
        body: formData,
      });
      const json = (await res.json()) as {
        id?: string;
        originalName?: string;
        error?: string;
      };
      if (!res.ok || !json.id) {
        toast.error(json.error ?? "File upload failed");
        return;
      }
      setAttachmentFileId(json.id);
      setAttachmentFileName(json.originalName ?? file.name);
      toast.success("Attachment uploaded");
    } catch {
      toast.error("File upload failed");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleAddField = () => {
    setCustomFields((prev) => [...prev, { label: "", value: "", isSecret: false }]);
  };

  const handleUpdateField = (idx: number, patch: Partial<VaultCustomField>) => {
    setCustomFields((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch } : item))
    );
  };

  const handleRemoveField = (idx: number) => {
    setCustomFields((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    let finalCategory = category;
    if (category === "create_new") {
      const slug = newCategoryName.trim().toLowerCase().replace(/\s+/g, "_");
      if (!slug) {
        toast.error("Enter a custom category name");
        return;
      }
      finalCategory = slug;
    }

    if (!editing && !password) {
      toast.error("Password is required for new credentials");
      return;
    }

    const cleanedFields = customFields
      .map((cf) => ({
        label: cf.label.trim(),
        value: cf.value,
        isSecret: Boolean(cf.isSecret),
      }))
      .filter((cf) => cf.label.length > 0);

    const targetFolderId = folderId === "__PERSONAL__" ? null : folderId;

    setSaving(true);
    try {
      if (editing) {
        const res = await updateVaultCredential({
          id: editing.id,
          title: title.trim(),
          category: finalCategory,
          folderId: targetFolderId,
          url: url.trim() || null,
          username: username.trim() || null,
          password: password.length > 0 ? password : null,
          notes: notes.trim() || null,
          customFields: cleanedFields,
          attachmentFileId,
        });
        if (!res.ok) {
          toast.error(res.error);
          return;
        }
        toast.success("Credential updated");
      } else {
        const res = await createVaultCredential({
          title: title.trim(),
          category: finalCategory,
          folderId: targetFolderId,
          url: url.trim() || null,
          username: username.trim() || null,
          password,
          notes: notes.trim() || null,
          customFields: cleanedFields,
          attachmentFileId,
        });
        if (!res.ok) {
          toast.error(res.error);
          return;
        }
        toast.success("Credential stored securely");
      }

      onOpenChange(false);
      onSaved();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex flex-col h-full p-0 w-full sm:max-w-2xl">
        <div className="relative overflow-hidden py-4 px-6 border-b border-primary/15 bg-gradient-to-br from-primary/[0.08] via-card/90 to-primary-glow/[0.05] shrink-0 pr-14">
          <SheetHeader>
            <SheetTitle>
              {editing ? "Edit Secure Credential" : "Add Secure Credential"}
            </SheetTitle>
            <SheetDescription>
              {editing
                ? "Update your credential card. Password changes are re-encrypted automatically."
                : "Create a new secure credentials card. Passwords are encrypted via server-side AES-256."}
            </SheetDescription>
          </SheetHeader>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto p-[10px] sm:p-4 space-y-[10px] sm:space-y-3.5">
            <SheetSectionCard icon={<FolderLock />} title="Credential Identity">
              <div className="space-y-1.5">
                <Label htmlFor="cred-title">Title</Label>
                <Input
                  id="cred-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Production VPS Root SSH"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="cred-folder">Folder</Label>
                  <Select value={folderId} onValueChange={setFolderId}>
                    <SelectTrigger id="cred-folder">
                      <SelectValue placeholder="Select vault folder" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__PERSONAL__">Personal Credentials</SelectItem>
                      {editableFolders.map((f) => (
                        <SelectItem key={f.id} value={f.id}>
                          {f.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="cred-category">Category</Label>
                  <Select value={category} onValueChange={setCategory}>
                    <SelectTrigger id="cred-category">
                      <SelectValue placeholder="Select category" />
                    </SelectTrigger>
                    <SelectContent>
                      {VAULT_DEFAULT_CATEGORIES.map((c) => (
                        <SelectItem key={c.value} value={c.value}>
                          {c.label}
                        </SelectItem>
                      ))}
                      {customCategories.map((c) => (
                        <SelectItem key={c} value={c} className="capitalize">
                          {c.replace(/_/g, " ")}
                        </SelectItem>
                      ))}
                      <SelectItem
                        value="create_new"
                        className="font-semibold text-primary cursor-pointer border-t border-border mt-1"
                      >
                        + Create New Category...
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {category === "create_new" && (
                <div className="space-y-1.5 bg-primary/5 p-3 rounded-xl border border-primary/10">
                  <Label htmlFor="cred-new-cat">New Category Name</Label>
                  <Input
                    id="cred-new-cat"
                    value={newCategoryName}
                    onChange={(e) => setNewCategoryName(e.target.value)}
                    placeholder="e.g. Payment Gateway"
                    required
                  />
                </div>
              )}
            </SheetSectionCard>

            <SheetSectionCard icon={<KeyRound />} title="Login Credentials">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="cred-username">Username / Email</Label>
                  <Input
                    id="cred-username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. root or admin@company.com"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="cred-url">Login URL / Host</Label>
                  <Input
                    id="cred-url"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder="e.g. https://panel.example.com"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="cred-password">
                    {editing ? "New Password (leave blank to keep current)" : "Password"}
                  </Label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-6 px-2 text-xs text-primary cursor-pointer"
                    onClick={() => {
                      setPassword(generateStrongPassword(20));
                      setShowPassword(true);
                    }}
                  >
                    <RefreshCw className="h-3 w-3 mr-1" />
                    Generate Strong
                  </Button>
                </div>
                <div className="relative">
                  <Input
                    id="cred-password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      editing
                        ? "Enter new password only if changing..."
                        : "e.g. Click Generate Strong or enter secret"
                    }
                    className="pr-10 font-mono"
                    required={!editing}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 absolute right-1 top-1/2 -translate-y-1/2 cursor-pointer"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </Button>
                </div>
              </div>
            </SheetSectionCard>

            {/* Custom Fields & Attachment */}
            <SheetSectionCard
              icon={<Paperclip />}
              title="Custom Fields & Attachment"
              action={
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs cursor-pointer"
                  onClick={handleAddField}
                >
                  <Plus className="h-3.5 w-3.5 mr-1" />
                  Add Field
                </Button>
              }
            >
              {customFields.length > 0 && (
                <div className="space-y-2">
                  {customFields.map((cf, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/60 dark:bg-white/[0.03] p-2.5 space-y-2"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <Input
                          value={cf.label}
                          onChange={(e) =>
                            handleUpdateField(idx, { label: e.target.value })
                          }
                          placeholder="e.g. SSH Port or Recovery PIN"
                        />
                        <Input
                          value={cf.value}
                          onChange={(e) =>
                            handleUpdateField(idx, { value: e.target.value })
                          }
                          placeholder="e.g. 2222 or backup code"
                        />
                      </div>
                      <div className="flex items-center justify-between">
                        <label className="inline-flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                          <Checkbox
                            checked={Boolean(cf.isSecret)}
                            onCheckedChange={(checked) =>
                              handleUpdateField(idx, { isSecret: Boolean(checked) })
                            }
                          />
                          Mask value on cards
                        </label>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-6 px-2 text-xs text-destructive hover:text-destructive cursor-pointer"
                          onClick={() => handleRemoveField(idx)}
                        >
                          <Trash2 className="h-3 w-3 mr-1" />
                          Remove
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-1.5">
                <Label>Key / Certificate Attachment (Optional)</Label>
                <Input
                  ref={fileInputRef}
                  type="file"
                  onChange={handleFileChange}
                  placeholder="Select key or document file"
                  className="hidden"
                />
                {attachmentFileId ? (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-border/60 bg-muted/30 px-3 py-2 text-xs">
                    <a
                      href={`/api/files/${attachmentFileId}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-primary hover:underline truncate"
                    >
                      <Paperclip className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">
                        {attachmentFileName ?? "Attached file"}
                      </span>
                    </a>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 shrink-0 text-destructive cursor-pointer"
                      onClick={() => {
                        setAttachmentFileId(null);
                        setAttachmentFileName(null);
                      }}
                      title="Remove attachment"
                    >
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-full h-11 border-dashed rounded-xl bg-slate-50/70 dark:bg-white/[0.03] hover:bg-indigo-50/40 cursor-pointer"
                    disabled={uploading}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Upload className="h-3.5 w-3.5 mr-1.5" />
                    {uploading
                      ? "Uploading..."
                      : "Upload File (.pem, .txt, .pdf, .zip, image)"}
                  </Button>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="cred-notes">Notes (Optional)</Label>
                <Textarea
                  id="cred-notes"
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. 2FA managed via HQ authenticator; rotate quarterly"
                />
              </div>
            </SheetSectionCard>
          </div>

          <div className="py-3.5 px-6 border-t border-primary/15 shrink-0 bg-muted/20 backdrop-blur-sm">
            <SheetFooter>
              <Button
                type="submit"
                className="w-full cursor-pointer"
                disabled={saving || uploading}
              >
                {saving
                  ? "Saving..."
                  : editing
                    ? "Save Credential Changes"
                    : "Save Credential"}
              </Button>
            </SheetFooter>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
