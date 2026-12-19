"use client";

import * as React from "react";
import {
  Check,
  Copy,
  Edit,
  ExternalLink,
  Eye,
  EyeOff,
  Key,
  Maximize2,
  Shield,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import type { VaultCredentialDto } from "@/app/actions/vault";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";
import {
  getVaultCategoryInfo,
  getVaultFaviconUrl,
  getVaultInitialsBg,
} from "./vault-folder-sidebar";

export interface RevealedVaultEntry {
  password: string;
  secondsLeft: number;
}

interface CredentialCardGridProps {
  credentials: VaultCredentialDto[];
  revealed: Record<string, RevealedVaultEntry>;
  loadingId: string | null;
  copiedKey: string | null;
  showFolderBadge?: boolean;
  emptySubtitle?: string;
  onToggleReveal: (cred: VaultCredentialDto) => void;
  onCopyPassword: (cred: VaultCredentialDto) => void;
  onQuickView: (cred: VaultCredentialDto) => void;
  onEdit: (cred: VaultCredentialDto) => void;
  onDelete: (cred: VaultCredentialDto) => void;
}

function normalizeUrl(raw: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function CredentialCardGrid({
  credentials,
  revealed,
  loadingId,
  copiedKey,
  showFolderBadge = false,
  emptySubtitle = "No passwords stored in this folder yet.",
  onToggleReveal,
  onCopyPassword,
  onQuickView,
  onEdit,
  onDelete,
}: CredentialCardGridProps) {
  const [imageErrors, setImageErrors] = React.useState<Record<string, boolean>>({});
  const [localCopied, setLocalCopied] = React.useState<string | null>(null);

  const handleCopyPlain = async (text: string, key: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setLocalCopied(key);
      toast.success(`${label} copied!`);
      window.setTimeout(() => {
        setLocalCopied((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      toast.error("Clipboard copy blocked by browser");
    }
  };

  if (credentials.length === 0) {
    return (
      <Card className="border-dashed bg-card/30 border-border/60">
        <CardContent className="flex flex-col items-center justify-center py-20 text-center text-muted-foreground">
          <Key className="h-10 w-10 mb-3 text-muted-foreground/60" />
          <p className="font-semibold text-base text-foreground">
            No Credentials Saved
          </p>
          <p className="text-sm mt-1 max-w-sm">{emptySubtitle}</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
      {credentials.map((cred) => {
        const catInfo = getVaultCategoryInfo(cred.category);
        const CatIcon = catInfo.icon;
        const favUrl = getVaultFaviconUrl(cred.url);
        const href = normalizeUrl(cred.url);
        const rev = revealed[cred.id];
        const canEdit = cred.permissionLevel === "EDIT";
        const isBusy = loadingId === cred.id;

        return (
          <Card
            key={cred.id}
            className="group overflow-hidden transition-all duration-300 hover:shadow-lg hover:-translate-y-0.5 hover:border-muted-foreground/20 bg-card/65 backdrop-blur-sm border border-border/50"
          >
            <CardHeader className="pb-3 flex flex-row items-start justify-between space-y-0 gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <div className="h-10 w-10 rounded-xl bg-accent flex items-center justify-center overflow-hidden border border-border shrink-0">
                  {favUrl && !imageErrors[cred.id] ? (
                    <img
                      src={favUrl}
                      alt={cred.title}
                      className="h-6 w-6 object-contain"
                      onError={() =>
                        setImageErrors((prev) => ({ ...prev, [cred.id]: true }))
                      }
                    />
                  ) : (
                    <div
                      className={cn(
                        "h-full w-full bg-gradient-to-br flex items-center justify-center font-bold text-sm text-white select-none",
                        getVaultInitialsBg(cred.title)
                      )}
                    >
                      {cred.title.charAt(0).toUpperCase()}
                    </div>
                  )}
                </div>
                <div className="min-w-0">
                  <CardTitle className="text-base font-semibold tracking-tight truncate max-w-[150px]">
                    {cred.title}
                  </CardTitle>
                  <CardDescription className="text-xs truncate max-w-[150px] mt-0.5">
                    {href && cred.url ? (
                      <a
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hover:underline inline-flex items-center gap-1 text-primary cursor-pointer"
                      >
                        <span className="truncate">
                          {cred.url.replace(/^https?:\/\/(www\.)?/i, "")}
                        </span>
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </a>
                    ) : (
                      "No login link"
                    )}
                  </CardDescription>
                </div>
              </div>

              <Badge
                variant="outline"
                className={cn(catInfo.color, "border px-2 py-0.5 font-medium shrink-0")}
              >
                <CatIcon className="h-3 w-3 mr-1" /> {catInfo.label}
              </Badge>
            </CardHeader>

            <CardContent className="space-y-4">
              {/* Rounded Username & Password Box */}
              <div className="space-y-2.5 bg-muted/30 rounded-xl p-3.5 border border-border/40">
                <div className="flex justify-between items-center text-sm gap-2">
                  <span className="text-muted-foreground font-medium text-xs shrink-0">
                    Username
                  </span>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-mono text-foreground select-all text-xs max-w-[135px] truncate">
                      {cred.username || "—"}
                    </span>
                    {cred.username && (
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-6 w-6 cursor-pointer shrink-0"
                        onClick={() =>
                          void handleCopyPlain(cred.username!, `usr:${cred.id}`, "Username")
                        }
                        title="Copy username"
                      >
                        {localCopied === `usr:${cred.id}` ? (
                          <Check className="h-3.5 w-3.5 text-emerald-500" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </Button>
                    )}
                  </div>
                </div>

                <div className="flex justify-between items-center text-sm border-t border-border/40 pt-2.5 gap-2">
                  <span className="text-muted-foreground font-medium text-xs shrink-0">
                    Password
                  </span>
                  <div className="flex items-center gap-1 min-w-0">
                    <span className="font-mono text-foreground font-semibold text-xs tracking-wider truncate max-w-[115px]">
                      {rev ? rev.password : "••••••••"}
                    </span>
                    {rev && (
                      <Badge
                        variant="outline"
                        className="text-[10px] font-mono px-1 py-0 h-4 shrink-0 border-primary/30 text-primary"
                      >
                        {rev.secondsLeft}s
                      </Badge>
                    )}
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-6 w-6 cursor-pointer shrink-0"
                      disabled={isBusy}
                      onClick={() => onToggleReveal(cred)}
                      title={rev ? "Hide password" : "Reveal password (auto-hides in 30s)"}
                    >
                      {rev ? (
                        <EyeOff className="h-3.5 w-3.5" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-6 w-6 cursor-pointer shrink-0"
                      disabled={isBusy}
                      onClick={() => onCopyPassword(cred)}
                      title="Copy password"
                    >
                      {copiedKey === `pwd:${cred.id}` ? (
                        <Check className="h-3.5 w-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </Button>
                  </div>
                </div>
              </div>

              {/* Custom Fields Preview (limit to 2, matching v1) */}
              {cred.customFields.length > 0 && (
                <div className="space-y-1.5 bg-accent/15 border border-border/20 rounded-lg p-2 text-xs">
                  {cred.customFields.slice(0, 2).map((cf, idx) => (
                    <div
                      key={`${cred.id}-cf-${idx}`}
                      className="flex justify-between items-center gap-2"
                    >
                      <span className="text-muted-foreground font-medium text-[11px] truncate max-w-[105px]">
                        {cf.label}:
                      </span>
                      <div className="flex items-center gap-1 max-w-[160px] min-w-0">
                        <span className="font-mono text-foreground/80 truncate text-[11px] select-all">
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
                              `cf:${cred.id}:${idx}`,
                              cf.label
                            )
                          }
                          title={`Copy ${cf.label}`}
                        >
                          {localCopied === `cf:${cred.id}:${idx}` ? (
                            <Check className="h-2.5 w-2.5 text-emerald-500" />
                          ) : (
                            <Copy className="h-2.5 w-2.5" />
                          )}
                        </Button>
                      </div>
                    </div>
                  ))}
                  {cred.customFields.length > 2 && (
                    <div className="text-[10px] text-primary/80 text-right font-medium">
                      + {cred.customFields.length - 2} more fields (Use Quick View)
                    </div>
                  )}
                </div>
              )}

              {/* Access / Folder & Shared Staff Chips */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                {showFolderBadge ? (
                  <div className="flex items-center gap-1 text-muted-foreground">
                    <span className="font-semibold text-xs">Folder:</span>
                    <Badge variant="secondary" className="px-1.5 py-0">
                      {cred.folderName ?? "Personal Credentials"}
                    </Badge>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5">
                    {canEdit ? (
                      <Badge
                        variant="outline"
                        className="bg-teal-500/10 text-teal-500 border-teal-500/20 text-[10px] py-0.5"
                      >
                        <ShieldCheck className="h-3 w-3 mr-0.5" /> Full Access
                      </Badge>
                    ) : (
                      <Badge
                        variant="outline"
                        className="bg-slate-500/10 text-slate-500 border-slate-500/20 text-[10px] py-0.5"
                      >
                        <Shield className="h-3 w-3 mr-0.5" /> View Only
                      </Badge>
                    )}
                  </div>
                )}

                {cred.sharedWith.length > 0 && (
                  <div className="flex items-center flex-wrap gap-1">
                    <span className="text-[10px] text-muted-foreground/80 font-medium">
                      Shared:
                    </span>
                    {cred.sharedWith.map((s) => (
                      <Badge
                        key={s.userId}
                        variant="secondary"
                        className="text-[9px] px-1 py-0 bg-muted/40 hover:bg-muted text-muted-foreground/90 font-normal border-border/30 rounded-md"
                        title={`${s.userName} (${s.permissionLevel})`}
                      >
                        {s.userName.split(" ")[0]}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>

              {/* Footer Action Row */}
              <div className="flex items-center gap-2 pt-2.5 border-t border-border/40">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-8 px-2 text-xs text-primary hover:text-primary hover:bg-primary/5 cursor-pointer mr-auto"
                  onClick={() => onQuickView(cred)}
                >
                  <Maximize2 className="h-3.5 w-3.5 mr-1" /> Quick View
                </Button>
                {canEdit && (
                  <>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-8 px-2 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
                      onClick={() => onEdit(cred)}
                    >
                      <Edit className="h-3.5 w-3.5 mr-1" /> Edit
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-8 px-2 text-xs text-destructive hover:text-destructive hover:bg-destructive/10 cursor-pointer"
                      onClick={() => onDelete(cred)}
                    >
                      <Trash2 className="h-3.5 w-3.5 mr-1" /> Delete
                    </Button>
                  </>
                )}
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
