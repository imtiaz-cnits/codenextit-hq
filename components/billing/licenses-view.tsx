"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Code2,
  KeyRound,
  Lock,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeroBanner } from "@/components/ui/page-banner";
import { ViewModeToggle } from "@/components/ui/view-mode-toggle";
import { SearchClearButton } from "@/components/ui/search-clear-button";
import {
  listSoftwareInstances,
  rotateLicenseKey,
  syncInstanceLicenseNow,
  type SerializedSoftwareInstance,
} from "@/app/actions/licenses";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import {
  LicenseFormSheet,
  type LicenseClientOption,
  type UnlinkedServiceOption,
} from "./license-form-sheet";
import {
  LicenseKeyRevealDialog,
  type RevealedLicenseKey,
} from "./license-key-reveal-dialog";
import { GraceOverrideDialog } from "./grace-override-dialog";
import { LicensesList } from "./licenses-list";

type LicenseFilterTab = "all" | "ACTIVE" | "ATTENTION" | "SUSPENDED";

export function LicensesView({
  initialInstances,
  unlinkedServices,
  clients,
  initialServiceFilter = null,
}: {
  initialInstances: SerializedSoftwareInstance[];
  unlinkedServices: UnlinkedServiceOption[];
  clients: LicenseClientOption[];
  initialServiceFilter?: string | null;
}) {
  const router = useRouter();
  const [instances, setInstances] = useState<SerializedSoftwareInstance[]>(initialInstances);
  const [tab, setTab] = useState<LicenseFilterTab>("all");
  const [search, setSearch] = useState("");
  const [serviceFilterId, setServiceFilterId] = useState<string | null>(initialServiceFilter);
  const [viewMode, setViewMode] = useState<"card" | "list">("list");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingInstance, setEditingInstance] = useState<SerializedSoftwareInstance | null>(null);
  const [revealedKey, setRevealedKey] = useState<RevealedLicenseKey | null>(null);
  const [overrideTarget, setOverrideTarget] = useState<SerializedSoftwareInstance | null>(null);
  const [rotateTarget, setRotateTarget] = useState<SerializedSoftwareInstance | null>(null);
  const [guideInstance, setGuideInstance] = useState<SerializedSoftwareInstance | null>(null);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [rotating, setRotating] = useState(false);

  const refreshInstances = async () => {
    const res = await listSoftwareInstances();
    if (res.ok) {
      setInstances(res.data);
    } else {
      toast.error(res.error);
    }
    router.refresh();
  };

  const kpis = useMemo(() => {
    let active = 0;
    let warning = 0;
    let grace = 0;
    let suspended = 0;
    for (const inst of instances) {
      if (inst.status === "ACTIVE") active += 1;
      else if (inst.status === "WARNING") warning += 1;
      else if (inst.status === "GRACE") grace += 1;
      else if (inst.status === "SUSPENDED") suspended += 1;
    }
    return { active, warning, grace, suspended };
  }, [instances]);

  const activeServiceFilter = useMemo(
    () => (serviceFilterId ? instances.find((i) => i.serviceId === serviceFilterId) ?? null : null),
    [serviceFilterId, instances]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return instances.filter((inst) => {
      if (serviceFilterId && inst.serviceId !== serviceFilterId) return false;
      if (tab === "ACTIVE" && inst.status !== "ACTIVE") return false;
      if (tab === "ATTENTION" && inst.status !== "WARNING" && inst.status !== "GRACE") return false;
      if (tab === "SUSPENDED" && inst.status !== "SUSPENDED") return false;
      if (!q) return true;
      return (
        inst.appName.toLowerCase().includes(q) ||
        inst.appDomain.toLowerCase().includes(q) ||
        inst.clientName.toLowerCase().includes(q) ||
        inst.serviceName.toLowerCase().includes(q) ||
        inst.licenseKeyPrefix.toLowerCase().includes(q)
      );
    });
  }, [instances, tab, search, serviceFilterId]);

  const handleSyncAndTestWebhook = async (inst: SerializedSoftwareInstance) => {
    setSyncingId(inst.id);
    try {
      const res = await syncInstanceLicenseNow(inst.id, true);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      const ev = res.data.evaluation;
      const hook = res.data.unlockWebhookResult;
      if (hook?.ok) {
        toast.success(
          `Synced ${inst.appName} (${ev.status} · ${ev.reminderMode}) — Unlock webhook delivered (HTTP ${hook.statusCode ?? 200}).`
        );
      } else if (hook) {
        toast.warning(
          `Synced ${inst.appName} (${ev.status} · ${ev.reminderMode}) — Webhook: ${hook.reason ?? `HTTP ${hook.statusCode ?? "failed"}`}.`
        );
      } else {
        toast.success(`Synced ${inst.appName}: ${ev.status} (${ev.reminderMode})`);
      }
      await refreshInstances();
    } finally {
      setSyncingId(null);
    }
  };

  const handleConfirmRotate = async () => {
    if (!rotateTarget) return;
    setRotating(true);
    try {
      const res = await rotateLicenseKey(rotateTarget.id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      const targetName = rotateTarget.appName;
      setRotateTarget(null);
      setRevealedKey({
        appName: targetName,
        rawKey: res.data.rawKey,
        mode: "rotated",
      });
      await refreshInstances();
    } finally {
      setRotating(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeroBanner
        icon={<KeyRound className="h-5 w-5" />}
        title="Software Licenses & Kill-Switch"
        description="Control service-level access locks, grace overrides, heartbeats, and API keys."
        actions={
          <Button
            className="gradient-primary text-primary-foreground shadow-elegant hover:opacity-95 transition-all h-10 px-4 rounded-xl font-semibold cursor-pointer"
            onClick={() => {
              setEditingInstance(null);
              setSheetOpen(true);
            }}
          >
            <Plus className="mr-1.5 h-4 w-4" />
            Provision License
          </Button>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="bg-card/60 border-border/60 shadow-sm">
          <CardContent className="p-5 flex items-start justify-between">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Active
              </p>
              <p className="text-2xl font-bold text-emerald-500">{kpis.active}</p>
            </div>
            <div className="h-9 w-9 rounded-lg bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 flex items-center justify-center">
              <ShieldCheck className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card className="bg-card/60 border-border/60 shadow-sm">
          <CardContent className="p-5 flex items-start justify-between">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Warning
              </p>
              <p className="text-2xl font-bold text-amber-500">{kpis.warning}</p>
            </div>
            <div className="h-9 w-9 rounded-lg bg-amber-500/10 text-amber-500 border border-amber-500/20 flex items-center justify-center">
              <AlertTriangle className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card className="bg-card/60 border-border/60 shadow-sm">
          <CardContent className="p-5 flex items-start justify-between">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Grace Period
              </p>
              <p className="text-2xl font-bold text-orange-500">{kpis.grace}</p>
            </div>
            <div className="h-9 w-9 rounded-lg bg-orange-500/10 text-orange-500 border border-orange-500/20 flex items-center justify-center">
              <ShieldAlert className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
        <Card className="bg-card/60 border-border/60 shadow-sm">
          <CardContent className="p-5 flex items-start justify-between">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Suspended
              </p>
              <p className="text-2xl font-bold text-rose-500">{kpis.suspended}</p>
            </div>
            <div className="h-9 w-9 rounded-lg bg-rose-500/10 text-rose-500 border border-rose-500/20 flex items-center justify-center">
              <Lock className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <Tabs
          value={tab}
          onValueChange={(v) => setTab(v as LicenseFilterTab)}
          className="w-full md:w-auto"
        >
          <div className="overflow-x-auto pb-2 -mx-4 px-4 md:mx-0 md:px-0 scrollbar-hide bg-transparent border-none">
            <TabsList className="inline-flex w-auto md:grid md:w-full md:max-w-[620px] p-1 h-auto bg-card/70 border border-border/60 rounded-2xl shadow-sm backdrop-blur-sm gap-1 whitespace-nowrap md:grid-cols-4">
              <TabsTrigger
                value="all"
                className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
              >
                <KeyRound className="h-4 w-4" /> All
              </TabsTrigger>
              <TabsTrigger
                value="ACTIVE"
                className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
              >
                <CheckCircle2 className="h-4 w-4" /> Active
              </TabsTrigger>
              <TabsTrigger
                value="ATTENTION"
                className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
              >
                <AlertTriangle className="h-4 w-4" /> Warning &amp; Grace
              </TabsTrigger>
              <TabsTrigger
                value="SUSPENDED"
                className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
              >
                <Lock className="h-4 w-4" /> Suspended
              </TabsTrigger>
            </TabsList>
          </div>
        </Tabs>

        <div className="flex items-center gap-2">
          <ViewModeToggle value={viewMode} onChange={setViewMode} />
          <div className="relative flex-1 md:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search app, domain, prefix..."
              className="h-10 rounded-xl pl-9 pr-9 bg-card/70 border-border/60 shadow-sm"
            />
            {search && <SearchClearButton onClick={() => setSearch("")} />}
          </div>
        </div>
      </div>

      {serviceFilterId && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/25 bg-primary/[0.06] px-3.5 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-muted-foreground">Filtered by Billing Service:</span>
            <span className="font-semibold text-primary">
              {activeServiceFilter?.serviceName ?? "Selected Service"}
            </span>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs cursor-pointer"
            onClick={() => {
              setServiceFilterId(null);
              router.replace("/billing/licenses");
            }}
          >
            <X className="h-3.5 w-3.5 mr-1" /> Show All Licenses
          </Button>
        </div>
      )}

      {filtered.length === 0 ? (
        <Card className="bg-card/60 border-border/60 shadow-sm">
          <CardContent className="py-12 text-center space-y-2">
            <KeyRound className="h-8 w-8 mx-auto text-muted-foreground/60" />
            <p className="text-sm font-medium">No software licenses found</p>
            <p className="text-xs text-muted-foreground">
              Provision a license for any client service to enable live status verification.
            </p>
          </CardContent>
        </Card>
      ) : (
        <LicensesList
          instances={filtered}
          viewMode={viewMode}
          syncingId={syncingId}
          onExtendGrace={(inst) => setOverrideTarget(inst)}
          onSync={(inst) => void handleSyncAndTestWebhook(inst)}
          onShowGuide={(inst) => setGuideInstance(inst)}
          onConfigure={(inst) => {
            setEditingInstance(inst);
            setSheetOpen(true);
          }}
          onRotate={(inst) => setRotateTarget(inst)}
        />
      )}

      <LicenseFormSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        clients={clients}
        unlinkedServices={unlinkedServices}
        editingInstance={editingInstance}
        onSaved={(revealed) => {
          if (revealed) setRevealedKey(revealed);
          void refreshInstances();
        }}
      />

      <LicenseKeyRevealDialog revealed={revealedKey} onClose={() => setRevealedKey(null)} />

      <GraceOverrideDialog
        instance={overrideTarget}
        open={Boolean(overrideTarget)}
        onOpenChange={(isOpen) => {
          if (!isOpen) setOverrideTarget(null);
        }}
        onUpdated={() => void refreshInstances()}
      />

      <Dialog
        open={Boolean(guideInstance)}
        onOpenChange={(isOpen) => {
          if (!isOpen) setGuideInstance(null);
        }}
      >
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto rounded-2xl p-5 space-y-3">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg">
              <Code2 className="h-5 w-5 text-primary" />
              Integration Guide
            </DialogTitle>
            <DialogDescription className="text-xs">
              Configure your Laravel or Next.js middleware for{" "}
              <strong>{guideInstance?.appName}</strong> ({guideInstance?.appDomain}).
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <div className="space-y-1.5">
              <p className="font-semibold text-foreground">
                1. Status Poll Endpoint (Bearer or X-License-Key)
              </p>
              <div className="rounded-lg border border-border bg-muted/40 p-3 font-mono text-[11px] overflow-x-auto whitespace-pre">
{`GET /api/v1/license/status
Authorization: Bearer ${guideInstance?.licenseKeyPrefix ?? "CNIT-XXXXXXXX"}-<YOUR_SECRET_KEY>
# Alternative header: X-License-Key: <FULL_KEY>
X-App-Domain: ${guideInstance?.appDomain ?? "app.clientdomain.com"}
X-App-Version: 1.0.0`}
              </div>
              <p className="text-muted-foreground">
                HTTP <code>Cache-Control</code> is capped at <code>private, max-age=300</code> (5
                min) even when JSON <code>cacheTtlSeconds</code> is higher (<code>7200</code> when{" "}
                <code>ACTIVE</code>, <code>3600</code> when <code>WARNING</code>,{" "}
                <code>900</code> when <code>GRACE</code>/<code>SUSPENDED</code>). Always fail-open
                on HQ network timeouts.
              </p>
            </div>

            <div className="space-y-1.5">
              <p className="font-semibold text-foreground">
                2. Response Fields &amp; Monthly Payment Policy
              </p>
              <div className="rounded-lg border border-border bg-muted/40 p-3 font-mono text-[11px] overflow-x-auto whitespace-pre">
{`{
  "valid": true,
  "status": "ACTIVE | WARNING | GRACE | SUSPENDED",
  "reminderMode": "NONE | NAVBAR | MODAL | LOCKED",
  "locked": false,
  "invoiceNumber": "INV-2027-0001",
  "dueAmount": 4000,
  "currency": "BDT",
  "overdueCount": 0,
  "daysOverdue": 0,
  "daysUntilDue": 8,
  "graceDays": 0,
  "earliestDueDate": "2027-02-10",
  "overrideUntil": null,
  "portalUrl": "https://hq.codenextit.com/portal/invoices",
  "supportPhone": "+880...",
  "supportEmail": "billing@codenextit.com",
  "message": "...",
  "cacheTtlSeconds": 900
}`}
              </div>
              <ul className="list-disc pl-4 space-y-1 text-muted-foreground">
                <li>
                  <code>NONE</code> (<code>ACTIVE</code>): No unpaid balance.
                </li>
                <li>
                  <code>NAVBAR</code> (<code>WARNING</code>, 25th prev month – 1st): Show navbar
                  banner + notification alert.
                </li>
                <li>
                  <code>MODAL</code> (<code>GRACE</code>, 2nd – 10th or within{" "}
                  <code>graceDays</code>): Show navbar alert + dashboard modal on every login.
                </li>
                <li>
                  <code>LOCKED</code> (<code>SUSPENDED</code>, 11th+ /{" "}
                  <code>daysOverdue &gt; graceDays</code>): Block login when{" "}
                  <code>locked === true</code>.
                </li>
              </ul>
            </div>

            <div className="space-y-1.5">
              <p className="font-semibold text-foreground">
                3. Instant-Unlock Webhook (HMAC-SHA256 with global{" "}
                <code>LICENSE_WEBHOOK_SECRET</code>)
              </p>
              <div className="rounded-lg border border-border bg-muted/40 p-3 font-mono text-[11px] overflow-x-auto whitespace-pre">
{`POST ${guideInstance?.webhookUnlockUrl ?? "https://app.clientdomain.com/api/cnit/unlock"}
Content-Type: application/json
X-CNIT-Event: license.unlocked
X-CNIT-Timestamp: <unix_epoch_seconds>
X-CNIT-Nonce: <32_hex_chars>
X-CNIT-Signature: sha256=<hmac_sha256(LICENSE_WEBHOOK_SECRET, timestamp + "." + nonce + "." + rawBody)>

{
  "event": "license.unlocked",
  "instanceId": "${guideInstance?.id ?? "<uuid>"}",
  "serviceId": "${guideInstance?.serviceId ?? "<uuid>"}",
  "appName": "${guideInstance?.appName ?? "Client App"}",
  "status": "ACTIVE",
  "locked": false,
  "timestamp": "2027-02-11T04:15:00.000Z"
}`}
              </div>
              <p className="text-muted-foreground">
                Verify timestamp skew (e.g. &le; 5 min), reject replayed nonces, compare{" "}
                <code>X-CNIT-Signature</code> using constant-time HMAC equality over{" "}
                <code>&quot;timestamp.nonce.rawBody&quot;</code>, then flush your cached license
                status immediately. Retries once after 500ms on network/5xx errors.
              </p>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={Boolean(rotateTarget)}
        onOpenChange={(isOpen) => {
          if (!isOpen) setRotateTarget(null);
        }}
      >
        <AlertDialogContent className="p-5">
          <AlertDialogHeader>
            <AlertDialogTitle>Rotate license key for {rotateTarget?.appName}?</AlertDialogTitle>
            <AlertDialogDescription>
              The existing key (<code>{rotateTarget?.licenseKeyPrefix}...</code>) will immediately
              stop authenticating. Update the client application&apos;s environment config right
              after rotation.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={rotating}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmRotate} disabled={rotating}>
              {rotating ? "Rotating..." : "Rotate Key Now"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
