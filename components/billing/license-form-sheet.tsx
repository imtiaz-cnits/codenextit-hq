"use client";

import { useEffect, useMemo, useState } from "react";
import { KeyRound, Loader2, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import {
  createSoftwareInstance,
  updateLicenseSettings,
  type SerializedSoftwareInstance,
} from "@/app/actions/licenses";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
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
import type { RevealedLicenseKey } from "./license-key-reveal-dialog";

export interface UnlinkedServiceOption {
  id: string;
  name: string;
  clientId: string;
  clientName: string;
}

export interface LicenseClientOption {
  id: string;
  label: string;
}

interface LicenseFormSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  clients: LicenseClientOption[];
  unlinkedServices: UnlinkedServiceOption[];
  editingInstance: SerializedSoftwareInstance | null;
  onSaved: (revealed?: RevealedLicenseKey) => void;
}

export function LicenseFormSheet({
  open,
  onOpenChange,
  clients,
  unlinkedServices,
  editingInstance,
  onSaved,
}: LicenseFormSheetProps) {
  const [selectedClientId, setSelectedClientId] = useState("");
  const [serviceId, setServiceId] = useState("");
  const [appName, setAppName] = useState("");
  const [appDomain, setAppDomain] = useState("");
  const [webhookUnlockUrl, setWebhookUnlockUrl] = useState("");
  const [customLockMessage, setCustomLockMessage] = useState("");
  const [autoSuspendEnabled, setAutoSuspendEnabled] = useState(true);
  const [graceDays, setGraceDays] = useState("5");
  const [submitting, setSubmitting] = useState(false);

  const filteredServices = useMemo(() => {
    if (!selectedClientId) return [];
    return unlinkedServices.filter((s) => s.clientId === selectedClientId);
  }, [selectedClientId, unlinkedServices]);

  useEffect(() => {
    if (!open) return;
    if (editingInstance) {
      setSelectedClientId("");
      setServiceId(editingInstance.serviceId);
      setAppName(editingInstance.appName);
      setAppDomain(editingInstance.appDomain);
      setWebhookUnlockUrl(editingInstance.webhookUnlockUrl ?? "");
      setCustomLockMessage(editingInstance.customLockMessage ?? "");
      setAutoSuspendEnabled(editingInstance.autoSuspendEnabled);
      setGraceDays(String(editingInstance.graceDays));
    } else {
      const initialClient = unlinkedServices[0]?.clientId ?? clients[0]?.id ?? "";
      setSelectedClientId(initialClient);
      const firstSvc = unlinkedServices.find((s) => s.clientId === initialClient);
      setServiceId(firstSvc?.id ?? "");
      setAppName("");
      setAppDomain("");
      setWebhookUnlockUrl("");
      setCustomLockMessage("");
      setAutoSuspendEnabled(true);
      setGraceDays("5");
    }
  }, [open, editingInstance, unlinkedServices, clients]);

  const handleClientChange = (nextClientId: string) => {
    setSelectedClientId(nextClientId);
    const firstSvc = unlinkedServices.find((s) => s.clientId === nextClientId);
    setServiceId(firstSvc?.id ?? "");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingInstance && !serviceId) {
      toast.error("Please select an unlinked client service.");
      return;
    }

    setSubmitting(true);
    try {
      if (editingInstance) {
        const res = await updateLicenseSettings({
          instanceId: editingInstance.id,
          appName,
          appDomain,
          autoSuspendEnabled,
          graceDays: Number(graceDays) || 0,
          customLockMessage: customLockMessage.trim() || null,
          webhookUnlockUrl: webhookUnlockUrl.trim() || null,
        });
        if (!res.ok) {
          toast.error(res.error);
          return;
        }
        toast.success("License settings updated.");
        const hook = res.data.unlockWebhookResult;
        if (hook) {
          if (hook.ok) {
            toast.success(`Unlock webhook delivered (HTTP ${hook.statusCode ?? 200}).`);
          } else {
            toast.warning(`Unlock webhook skipped/failed: ${hook.reason ?? `HTTP ${hook.statusCode ?? "error"}`}`);
          }
        }
        onOpenChange(false);
        onSaved();
      } else {
        const res = await createSoftwareInstance({
          serviceId,
          appName,
          appDomain,
          webhookUnlockUrl: webhookUnlockUrl.trim() || null,
          customLockMessage: customLockMessage.trim() || null,
        });
        if (!res.ok) {
          toast.error(res.error);
          return;
        }
        toast.success("Software license provisioned.");
        onOpenChange(false);
        onSaved({
          appName: res.data.appName,
          rawKey: res.data.rawKey,
          mode: "created",
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex flex-col h-full p-0 w-full sm:max-w-2xl">
        <div className="relative overflow-hidden py-4 px-6 border-b border-primary/15 bg-gradient-to-br from-primary/[0.08] via-card/90 to-primary-glow/[0.05] shrink-0 pr-14">
          <SheetHeader>
            <SheetTitle>
              {editingInstance ? "Configure Software License" : "Provision Software License"}
            </SheetTitle>
            <SheetDescription>
              {editingInstance
                ? "Update kill-switch rules, unlock webhook, and lock screen message."
                : "Bind a deployed client application to a billing service with a SHA-256 license key."}
            </SheetDescription>
          </SheetHeader>
        </div>

        <form className="flex flex-col flex-1 min-h-0" onSubmit={handleSubmit}>
          <div className="flex-1 overflow-y-auto p-[10px] sm:p-4 space-y-[10px] sm:space-y-3.5">
            <SheetSectionCard icon={<KeyRound />} title="Application Binding">
              {!editingInstance && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <Label htmlFor="lic-client">Client *</Label>
                    <Select value={selectedClientId} onValueChange={handleClientChange}>
                      <SelectTrigger id="lic-client">
                        <SelectValue placeholder="Select a client" />
                      </SelectTrigger>
                      <SelectContent>
                        {clients.length === 0 ? (
                          <SelectItem value="__none" disabled>
                            No clients found
                          </SelectItem>
                        ) : (
                          clients.map((c) => (
                            <SelectItem key={c.id} value={c.id}>
                              {c.label}
                            </SelectItem>
                          ))
                        )}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="lic-service">Client Service / Project *</Label>
                    <Select
                      value={serviceId}
                      onValueChange={setServiceId}
                      disabled={!selectedClientId || filteredServices.length === 0}
                    >
                      <SelectTrigger id="lic-service">
                        <SelectValue
                          placeholder={
                            !selectedClientId
                              ? "Select a client first"
                              : filteredServices.length === 0
                                ? "No unlinked services for this client"
                                : "Select a service / project"
                          }
                        />
                      </SelectTrigger>
                      <SelectContent>
                        {filteredServices.length === 0 ? (
                          <SelectItem value="__none" disabled>
                            No unlinked services for this client
                          </SelectItem>
                        ) : (
                          filteredServices.map((s) => (
                            <SelectItem key={s.id} value={s.id}>
                              {s.name}
                            </SelectItem>
                          ))
                        )}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="lic-app-name">Application Name *</Label>
                  <Input
                    id="lic-app-name"
                    required
                    value={appName}
                    onChange={(e) => setAppName(e.target.value)}
                    placeholder="e.g. MACS School ERP"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="lic-app-domain">Production Domain *</Label>
                  <Input
                    id="lic-app-domain"
                    required
                    value={appDomain}
                    onChange={(e) => setAppDomain(e.target.value)}
                    placeholder="e.g. erp.macsschool.edu.bd"
                  />
                </div>
              </div>
            </SheetSectionCard>

            <SheetSectionCard icon={<ShieldAlert />} title="Enforcement & Webhook">
              {editingInstance && (
                <>
                  <div className="flex items-center justify-between rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] p-3">
                    <div className="space-y-0.5 pr-3">
                      <Label htmlFor="lic-auto-suspend" className="text-sm font-medium">
                        Auto-Suspend Enforcement
                      </Label>
                      <p className="text-xs text-muted-foreground">
                        Automatically transition to SUSPENDED after overdue grace days.
                      </p>
                    </div>
                    <Switch
                      id="lic-auto-suspend"
                      checked={autoSuspendEnabled}
                      onCheckedChange={setAutoSuspendEnabled}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="lic-grace-days">Service Grace Days</Label>
                    <Input
                      id="lic-grace-days"
                      type="number"
                      min="0"
                      max="90"
                      value={graceDays}
                      onChange={(e) => setGraceDays(e.target.value)}
                      placeholder="e.g. 5"
                    />
                  </div>
                </>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="lic-webhook-url">Instant Unlock Webhook URL (Optional)</Label>
                <Input
                  id="lic-webhook-url"
                  type="url"
                  value={webhookUnlockUrl}
                  onChange={(e) => setWebhookUnlockUrl(e.target.value)}
                  placeholder="e.g. https://erp.clientdomain.com/api/cnit/unlock"
                />
              </div>

              <div className="rounded-xl border border-primary/20 bg-primary/5 p-3 text-xs text-muted-foreground space-y-1">
                <p className="font-semibold text-foreground">Global HMAC Webhook Signing</p>
                <p>
                  All outbound unlock webhooks are signed globally with{" "}
                  <code className="font-mono text-foreground">LICENSE_WEBHOOK_SECRET</code> using{" "}
                  <code className="font-mono text-foreground">X-CNIT-Timestamp</code>,{" "}
                  <code className="font-mono text-foreground">X-CNIT-Nonce</code>, and{" "}
                  <code className="font-mono text-foreground">X-CNIT-Signature</code> (HMAC-SHA256
                  over <code className="font-mono text-foreground">timestamp.nonce.rawBody</code>).
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="lic-lock-msg">Custom Lock Screen Message (Optional)</Label>
                <Textarea
                  id="lic-lock-msg"
                  rows={3}
                  value={customLockMessage}
                  onChange={(e) => setCustomLockMessage(e.target.value)}
                  placeholder="e.g. Subscription invoice overdue. Please contact CodeNext IT billing (+880 17XX-XXXXXX) or pay via portal to restore access."
                />
              </div>
            </SheetSectionCard>
          </div>

          <div className="py-3.5 px-6 border-t border-primary/15 shrink-0 bg-muted/20 backdrop-blur-sm">
            <SheetFooter>
              <Button
                type="submit"
                className="w-full cursor-pointer"
                disabled={submitting || (!editingInstance && !serviceId)}
              >
                {submitting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : editingInstance ? (
                  "Save License Settings"
                ) : (
                  "Generate License Key"
                )}
              </Button>
            </SheetFooter>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
