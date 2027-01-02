"use client";

import * as React from "react";
import { SharePermissionLevel } from "@prisma/client";
import {
  Check,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Loader2,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import { toast } from "sonner";
import {
  updateVaultCredential,
  updateVaultCredentialSharing,
  type VaultCredentialDto,
  type VaultFolderDto,
  type VaultStaffOption,
} from "@/app/actions/vault";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { RevealedVaultEntry } from "./credential-card-grid";
import {
  getVaultCategoryInfo,
  getVaultFaviconUrl,
  getVaultInitialsBg,
} from "./vault-folder-sidebar";

interface VaultQuickViewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  credential: VaultCredentialDto | null;
  folders: VaultFolderDto[];
  staffOptions: VaultStaffOption[];
  revealed: RevealedVaultEntry | undefined;
  loadingDecrypt: boolean;
  copiedKey: string | null;
  onToggleReveal: (cred: VaultCredentialDto) => void;
  onCopyPassword: (cred: VaultCredentialDto) => void;
  onSaved: () => void;
}

export function VaultQuickViewDialog({
  open,
  onOpenChange,
  credential,
  folders,
  staffOptions,
  revealed,
  loadingDecrypt,
  copiedKey,
  onToggleReveal,
  onCopyPassword,
  onSaved,
}: VaultQuickViewDialogProps) {
  const [imgErr, setImgErr] = React.useState(false);
  const [moveFolderId, setMoveFolderId] = React.useState<string>("__PERSONAL__");
  const [moving, setMoving] = React.useState(false);
  const [shareMap, setShareMap] = React.useState<Record<string, SharePermissionLevel>>(
    {}
  );
  const [savingShares, setSavingShares] = React.useState(false);
  const [localCopied, setLocalCopied] = React.useState<string | null>(null);

  const editableFolders = React.useMemo(
    () => folders.filter((f) => f.permissionLevel === "EDIT"),
    [folders]
  );

  React.useEffect(() => {
    if (!open || !credential) return;
    setImgErr(false);
    setMoveFolderId(credential.folderId ?? "__PERSONAL__");
    const nextShares: Record<string, SharePermissionLevel> = {};
    for (const s of credential.sharedWith) {
      nextShares[s.userId] = s.permissionLevel;
    }
    setShareMap(nextShares);
  }, [open, credential]);

  const handleCopyPlain = async (value: string, key: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setLocalCopied(key);
      toast.success(`${label} copied!`);
      window.setTimeout(() => {
        setLocalCopied((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      toast.error("Clipboard copy blocked by browser");
    }
  };

  const handleMoveFolder = async () => {
    if (!credential) return;
    setMoving(true);
    try {
      const targetFolderId = moveFolderId === "__PERSONAL__" ? null : moveFolderId;
      const res = await updateVaultCredential({
        id: credential.id,
        title: credential.title,
        category: credential.category,
        folderId: targetFolderId,
        url: credential.url,
        username: credential.username,
        password: null,
        notes: credential.notes,
        customFields: credential.customFields,
        attachmentFileId: credential.attachmentFileId,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Credential moved to folder");
      onSaved();
    } finally {
      setMoving(false);
    }
  };

  const handleSaveSharing = async () => {
    if (!credential) return;
    setSavingShares(true);
    try {
      const shares = Object.entries(shareMap).map(([userId, permissionLevel]) => ({
        userId,
        permissionLevel,
      }));
      const res = await updateVaultCredentialSharing({
        credentialId: credential.id,
        shares,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Sharing settings saved");
      onSaved();
    } finally {
      setSavingShares(false);
    }
  };

  const canEdit = credential?.permissionLevel === "EDIT";
  const favUrl = credential ? getVaultFaviconUrl(credential.url) : null;
  const catInfo = credential ? getVaultCategoryInfo(credential.category) : null;
  const normalizedUrl = credential?.url
    ? /^https?:\/\//i.test(credential.url)
      ? credential.url
      : `https://${credential.url}`
    : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[500px] bg-card/95 border border-border/60 rounded-3xl shadow-xl backdrop-blur-md p-0 overflow-hidden max-h-[88vh] flex flex-col">
        {credential && catInfo && (
          <>
            <DialogHeader className="p-5 pb-3 border-b border-border/40 shrink-0">
              <DialogTitle className="flex items-center gap-3 text-base">
                <div className="h-10 w-10 rounded-xl bg-accent flex items-center justify-center overflow-hidden border border-border shrink-0">
                  {favUrl && !imgErr ? (
                    <img
                      src={favUrl}
                      alt={credential.title}
                      className="h-6 w-6 object-contain"
                      onError={() => setImgErr(true)}
                    />
                  ) : (
                    <div
                      className={cn(
                        "h-full w-full bg-gradient-to-br flex items-center justify-center font-bold text-sm text-white select-none",
                        getVaultInitialsBg(credential.title)
                      )}
                    >
                      {credential.title.charAt(0).toUpperCase()}
                    </div>
                  )}
                </div>
                <div className="flex flex-col items-start gap-0.5 min-w-0 flex-1">
                  <span className="truncate w-full leading-tight">
                    {credential.title}
                  </span>
                  <span className="text-[10px] text-muted-foreground font-normal flex items-center gap-1.5 flex-wrap">
                    <span>
                      Folder:{" "}
                      <span className="font-semibold text-foreground">
                        {credential.folderName ?? "Personal Credentials"}
                      </span>
                    </span>
                    <span className="h-1 w-1 rounded-full bg-border" />
                    <span>
                      Created:{" "}
                      <span className="font-semibold text-foreground">
                        {formatDate(credential.createdAt)}
                      </span>
                    </span>
                    {credential.updatedAt &&
                      credential.updatedAt !== credential.createdAt && (
                        <>
                          <span className="h-1 w-1 rounded-full bg-border" />
                          <span>
                            Updated:{" "}
                            <span className="font-semibold text-foreground">
                              {formatDate(credential.updatedAt)}
                            </span>
                          </span>
                        </>
                      )}
                  </span>
                </div>
              </DialogTitle>
              <DialogDescription className="sr-only">
                Credential details and sharing settings.
              </DialogDescription>
            </DialogHeader>

            <Tabs defaultValue="details" className="w-full flex-1 flex flex-col min-h-0">
              <div className="overflow-x-auto pb-2 px-4 pt-3 shrink-0 bg-transparent border-none scrollbar-hide flex justify-center">
                <TabsList
                  className={cn(
                    "inline-flex w-auto md:grid md:w-full md:max-w-[360px] p-1 h-auto bg-card/75 border border-primary/12 rounded-2xl cnit-glow-surface gap-1 whitespace-nowrap",
                    canEdit ? "md:grid-cols-2" : "md:grid-cols-1"
                  )}
                >
                  <TabsTrigger
                    value="details"
                    className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
                  >
                    <ShieldCheck className="h-4 w-4 shrink-0" />
                    Credentials Detail
                  </TabsTrigger>
                  {canEdit && (
                    <TabsTrigger
                      value="manage"
                      className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
                    >
                      <SlidersHorizontal className="h-4 w-4 shrink-0" />
                      Access & Settings
                    </TabsTrigger>
                  )}
                </TabsList>
              </div>

              <div className="flex-1 overflow-y-auto p-4 pt-1 space-y-2.5 min-h-0">
                <TabsContent value="details" className="mt-0 space-y-2.5 outline-none">
                  <div className="flex justify-between items-center bg-muted/30 border border-border/30 rounded-xl px-3 py-1.5">
                    <span className="text-xs text-muted-foreground font-semibold">
                      Category
                    </span>
                    <Badge
                      variant="outline"
                      className={cn(
                        catInfo.color,
                        "border px-2 py-0.5 font-semibold text-[10px]"
                      )}
                    >
                      {catInfo.label}
                    </Badge>
                  </div>

                  <div className="space-y-1">
                    <span className="text-xs text-muted-foreground font-semibold">
                      Login Link
                    </span>
                    <div className="flex items-center justify-between bg-muted/40 rounded-xl px-3 py-1.5 border border-border/30 text-xs gap-2">
                      <span className="truncate text-foreground font-medium">
                        {credential.url || "—"}
                      </span>
                      {normalizedUrl && (
                        <a
                          href={normalizedUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-primary hover:text-primary/80 flex items-center justify-center p-1 hover:bg-muted/80 rounded-lg cursor-pointer transition-colors shrink-0"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <span className="text-xs text-muted-foreground font-semibold">
                      Username / Email
                    </span>
                    <div className="flex items-center justify-between bg-muted/40 rounded-xl px-3 py-1.5 border border-border/30 text-xs gap-2">
                      <span className="font-mono text-foreground select-all truncate font-medium">
                        {credential.username || "—"}
                      </span>
                      {credential.username && (
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-6 w-6 hover:bg-muted cursor-pointer shrink-0"
                          onClick={() =>
                            void handleCopyPlain(
                              credential.username!,
                              `qv-usr:${credential.id}`,
                              "Username"
                            )
                          }
                        >
                          {localCopied === `qv-usr:${credential.id}` ? (
                            <Check className="h-3.5 w-3.5 text-emerald-500" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </Button>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <span className="text-xs text-muted-foreground font-semibold">
                      Password
                    </span>
                    <div className="flex items-center justify-between bg-muted/40 rounded-xl px-3 py-1.5 border border-border/30 text-xs gap-2">
                      <span className="font-mono text-foreground font-bold tracking-wider select-all truncate">
                        {revealed ? revealed.password : "••••••••"}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {revealed && (
                          <Badge
                            variant="outline"
                            className="text-[10px] font-mono px-1 py-0 h-4 border-primary/30 text-primary"
                          >
                            {revealed.secondsLeft}s
                          </Badge>
                        )}
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-6 w-6 hover:bg-muted cursor-pointer"
                          disabled={loadingDecrypt}
                          onClick={() => onToggleReveal(credential)}
                        >
                          {revealed ? (
                            <EyeOff className="h-3.5 w-3.5" />
                          ) : (
                            <Eye className="h-3.5 w-3.5" />
                          )}
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-6 w-6 hover:bg-muted cursor-pointer"
                          disabled={loadingDecrypt}
                          onClick={() => onCopyPassword(credential)}
                        >
                          {copiedKey === `pwd:${credential.id}` ? (
                            <Check className="h-3.5 w-3.5 text-emerald-500" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </Button>
                      </div>
                    </div>
                  </div>

                  {credential.customFields.length > 0 && (
                    <div className="space-y-1 border-t border-border/40 pt-2">
                      <span className="text-xs text-muted-foreground font-semibold">
                        Additional Details
                      </span>
                      <div className="space-y-1.5">
                        {credential.customFields.map((cf, idx) => (
                          <div
                            key={`${credential.id}-qv-cf-${idx}`}
                            className="flex justify-between items-center bg-accent/20 rounded-xl px-3 py-1 border border-border/20 text-xs gap-2"
                          >
                            <span className="text-muted-foreground font-semibold truncate">
                              {cf.label}
                            </span>
                            <div className="flex items-center gap-1.5 max-w-[260px] min-w-0">
                              <span className="font-mono text-foreground select-all truncate font-medium">
                                {cf.isSecret ? "••••••••" : cf.value}
                              </span>
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="h-5 w-5 hover:bg-muted cursor-pointer shrink-0"
                                onClick={() =>
                                  void handleCopyPlain(
                                    cf.value,
                                    `qv-cf:${credential.id}:${idx}`,
                                    cf.label
                                  )
                                }
                              >
                                {localCopied === `qv-cf:${credential.id}:${idx}` ? (
                                  <Check className="h-2.5 w-2.5 text-emerald-500" />
                                ) : (
                                  <Copy className="h-2.5 w-2.5" />
                                )}
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {credential.notes && (
                    <div className="space-y-1 border-t border-border/40 pt-2">
                      <span className="text-xs text-muted-foreground font-semibold">
                        Notes / Description
                      </span>
                      <div className="text-xs bg-accent/10 border border-border/20 p-2.5 rounded-xl italic leading-relaxed text-muted-foreground/90 whitespace-pre-wrap">
                        {credential.notes}
                      </div>
                    </div>
                  )}

                  {credential.attachmentFileId && (
                    <div className="space-y-1 border-t border-border/40 pt-2">
                      <span className="text-xs text-muted-foreground font-semibold">
                        Attachment
                      </span>
                      <div className="flex items-center justify-between bg-muted/40 rounded-xl px-3 py-1.5 border border-border/30 text-xs gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <FileText className="h-4 w-4 text-primary shrink-0" />
                          <span className="font-mono text-foreground text-xs truncate">
                            {credential.attachmentFileName ?? "credential-file"}
                          </span>
                        </div>
                        <Button
                          asChild
                          size="sm"
                          variant="ghost"
                          className="h-7 text-primary hover:text-primary/80 hover:bg-primary/5 cursor-pointer shrink-0 text-xs px-2"
                        >
                          <a
                            href={`/api/files/${credential.attachmentFileId}`}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Download
                          </a>
                        </Button>
                      </div>
                    </div>
                  )}
                </TabsContent>

                {canEdit && (
                  <TabsContent value="manage" className="mt-0 space-y-2.5 outline-none">
                    <div className="space-y-1.5 bg-muted/20 border border-border/30 rounded-xl p-3">
                      <Label className="text-xs font-semibold text-muted-foreground">
                        Move to Folder
                      </Label>
                      <div className="flex gap-2">
                        <Select value={moveFolderId} onValueChange={setMoveFolderId}>
                          <SelectTrigger className="flex-1 bg-background border border-border/40 rounded-xl cursor-pointer h-8 text-xs">
                            <SelectValue placeholder="Select Folder" />
                          </SelectTrigger>
                          <SelectContent className="max-h-[180px]">
                            <SelectItem value="__PERSONAL__">
                              None (Personal Credentials)
                            </SelectItem>
                            {editableFolders.map((f) => (
                              <SelectItem
                                key={f.id}
                                value={f.id}
                                className="cursor-pointer"
                              >
                                {f.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => void handleMoveFolder()}
                          disabled={moving}
                          className="rounded-xl h-8 shrink-0 cursor-pointer px-4 text-xs"
                        >
                          {moving ? <Loader2 className="h-3 w-3 animate-spin" /> : "Move"}
                        </Button>
                      </div>
                    </div>

                    <div className="space-y-2 bg-muted/20 border border-border/30 rounded-xl p-3">
                      <Label className="text-xs font-semibold text-muted-foreground">
                        Sharing Settings
                      </Label>
                      <div className="bg-background border border-border/40 rounded-xl p-2.5 space-y-1.5 max-h-[180px] overflow-y-auto">
                        {staffOptions.length === 0 ? (
                          <div className="text-[11px] text-muted-foreground italic text-center py-2">
                            No other staff profiles found to share with.
                          </div>
                        ) : (
                          staffOptions.map((s) => {
                            if (s.id === credential.createdById) {
                              return (
                                <div
                                  key={s.id}
                                  className="flex items-center justify-between gap-2 text-xs border-b border-border/10 pb-1 last:border-0 last:pb-0 opacity-80 py-0.5"
                                >
                                  <span className="font-medium text-muted-foreground select-none">
                                    {s.name}
                                  </span>
                                  <Badge
                                    variant="outline"
                                    className="text-[9px] py-0 px-1.5 font-normal text-emerald-500 border-emerald-500/30 bg-emerald-500/5 shrink-0"
                                  >
                                    Creator / Owner
                                  </Badge>
                                </div>
                              );
                            }

                            const level = shareMap[s.id];
                            const checked = Boolean(level);
                            return (
                              <div
                                key={s.id}
                                className="flex items-center justify-between gap-2 text-xs border-b border-border/10 pb-1 last:border-0 last:pb-0"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <Checkbox
                                    id={`qv-share-${s.id}`}
                                    checked={checked}
                                    onCheckedChange={(c) => {
                                      setShareMap((prev) => {
                                        const next = { ...prev };
                                        if (c) {
                                          next[s.id] =
                                            next[s.id] ?? SharePermissionLevel.VIEW;
                                        } else {
                                          delete next[s.id];
                                        }
                                        return next;
                                      });
                                    }}
                                  />
                                  <Label
                                    htmlFor={`qv-share-${s.id}`}
                                    className="cursor-pointer select-none font-medium text-xs truncate"
                                  >
                                    {s.name}
                                  </Label>
                                </div>
                                {checked && (
                                  <Select
                                    value={level}
                                    onValueChange={(lvl) =>
                                      setShareMap((prev) => ({
                                        ...prev,
                                        [s.id]: lvl as SharePermissionLevel,
                                      }))
                                    }
                                  >
                                    <SelectTrigger className="w-[90px] h-6 text-[10px] cursor-pointer bg-background px-1.5">
                                      <SelectValue placeholder="Access" />
                                    </SelectTrigger>
                                    <SelectContent>
                                      <SelectItem
                                        value={SharePermissionLevel.VIEW}
                                        className="text-[11px] cursor-pointer"
                                      >
                                        View Only
                                      </SelectItem>
                                      <SelectItem
                                        value={SharePermissionLevel.EDIT}
                                        className="text-[11px] cursor-pointer"
                                      >
                                        Can Edit
                                      </SelectItem>
                                    </SelectContent>
                                  </Select>
                                )}
                              </div>
                            );
                          })
                        )}
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => void handleSaveSharing()}
                        disabled={savingShares}
                        className="w-full rounded-xl cursor-pointer h-8 text-xs font-semibold"
                      >
                        {savingShares ? (
                          <Loader2 className="h-3 w-3 animate-spin mr-1" />
                        ) : (
                          "Save Sharing Settings"
                        )}
                      </Button>
                    </div>
                  </TabsContent>
                )}
              </div>
            </Tabs>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
