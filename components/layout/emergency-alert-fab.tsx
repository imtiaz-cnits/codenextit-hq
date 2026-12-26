"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Bell,
  CreditCard,
  FileSpreadsheet,
  FolderKanban,
  Globe,
  KeyRound,
  Receipt,
  RefreshCw,
  ShieldCheck,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  getEmergencyAlerts,
  type EmergencyAlertCategory,
  type EmergencyAlertItem,
} from "@/app/actions/emergency-alerts";
import { Badge } from "@/components/ui/badge";
import { formatCurrency, formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

const CATEGORY_META: Record<
  EmergencyAlertCategory,
  { icon: LucideIcon; label: string; cls: string }
> = {
  invoice: {
    icon: Receipt,
    label: "Invoice",
    cls: "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20",
  },
  service: {
    icon: CreditCard,
    label: "Bill Date",
    cls: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20",
  },
  license: {
    icon: KeyRound,
    label: "License",
    cls: "bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/20",
  },
  project: {
    icon: FolderKanban,
    label: "Project",
    cls: "bg-violet-500/10 text-violet-600 dark:text-violet-400 border-violet-500/20",
  },
  domain: {
    icon: Globe,
    label: "Domain",
    cls: "bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20",
  },
  reminder: {
    icon: Bell,
    label: "Reminder",
    cls: "bg-orange-500/10 text-orange-600 dark:text-orange-400 border-orange-500/20",
  },
  agreement: {
    icon: FileSpreadsheet,
    label: "Agreement",
    cls: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20",
  },
};

function subscribeMobile(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  const mql = window.matchMedia("(max-width: 639px)");
  mql.addEventListener("change", callback);
  return () => mql.removeEventListener("change", callback);
}

function getMobileSnapshot() {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(max-width: 639px)").matches;
}

function getServerMobileSnapshot() {
  return false;
}

function urgencyPill(item: EmergencyAlertItem) {
  if (item.daysLeft < 0) {
    return {
      text: `${Math.abs(item.daysLeft)}d overdue`,
      cls: "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30",
    };
  }
  if (item.daysLeft === 0) {
    return {
      text: "Due today",
      cls: "bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/30",
    };
  }
  return {
    text: `In ${item.daysLeft}d`,
    cls: "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30",
  };
}

export function EmergencyAlertFab({
  hidden = false,
}: {
  hidden?: boolean;
}) {
  const router = useRouter();
  const isMobile = React.useSyncExternalStore(
    subscribeMobile,
    getMobileSnapshot,
    getServerMobileSnapshot
  );
  const [open, setOpen] = React.useState(false);
  const [filter, setFilter] = React.useState<"all" | "overdue" | "soon">("all");
  const [alerts, setAlerts] = React.useState<EmergencyAlertItem[]>([]);
  const [overdueCount, setOverdueCount] = React.useState(0);
  const [soonCount, setSoonCount] = React.useState(0);
  const [loading, setLoading] = React.useState(false);

  const loadAlerts = React.useCallback(async (spin = false) => {
    if (spin) setLoading(true);
    try {
      const res = await getEmergencyAlerts();
      if (res.ok) {
        setAlerts(res.data.alerts);
        setOverdueCount(res.data.overdueCount);
        setSoonCount(res.data.soonCount);
      }
    } finally {
      if (spin) setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    const initId = window.setTimeout(() => {
      void loadAlerts(false);
    }, 0);
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadAlerts(false);
      }
    }, 300000);
    return () => {
      window.clearTimeout(initId);
      window.clearInterval(id);
    };
  }, [loadAlerts]);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const totalCount = alerts.length;
  const visible =
    filter === "overdue"
      ? alerts.filter((a) => a.daysLeft < 0)
      : filter === "soon"
        ? alerts.filter((a) => a.daysLeft >= 0)
        : alerts;

  const panelContent = (
    <>
      <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-rose-500/20 bg-gradient-to-r from-rose-500/10 via-amber-500/5 to-transparent shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/25 shrink-0">
            <AlertTriangle className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h4 className="font-bold text-sm leading-tight truncate">Emergency Alerts</h4>
            <p className="text-[11px] text-muted-foreground leading-tight">
              Overdue &amp; due within 7 days
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => void loadAlerts(true)}
            aria-label="Refresh emergency alerts"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/70 transition-colors cursor-pointer"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
          </button>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close emergency alerts"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/70 transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex items-center gap-1.5 px-4 py-2 border-b border-border/50 bg-muted/15 shrink-0">
        <button
          type="button"
          onClick={() => setFilter("all")}
          className={cn(
            "px-2.5 py-1 rounded-full text-xs font-semibold border transition-all cursor-pointer",
            filter === "all"
              ? "border-primary/40 bg-background text-primary shadow-sm"
              : "border-transparent text-muted-foreground hover:text-foreground"
          )}
        >
          All ({totalCount})
        </button>
        <button
          type="button"
          onClick={() => setFilter("overdue")}
          className={cn(
            "px-2.5 py-1 rounded-full text-xs font-semibold border transition-all cursor-pointer",
            filter === "overdue"
              ? "border-rose-500/40 bg-background text-rose-600 dark:text-rose-400 shadow-sm"
              : "border-transparent text-muted-foreground hover:text-foreground"
          )}
        >
          Overdue ({overdueCount})
        </button>
        <button
          type="button"
          onClick={() => setFilter("soon")}
          className={cn(
            "px-2.5 py-1 rounded-full text-xs font-semibold border transition-all cursor-pointer",
            filter === "soon"
              ? "border-amber-500/40 bg-background text-amber-600 dark:text-amber-400 shadow-sm"
              : "border-transparent text-muted-foreground hover:text-foreground"
          )}
        >
          Next 7d ({soonCount})
        </button>
      </div>

      <div className="flex-1 min-h-0 max-h-[340px] overflow-y-auto divide-y divide-border/45">
        {visible.length === 0 ? (
          <div className="p-8 text-center space-y-1.5">
            <ShieldCheck className="h-8 w-8 mx-auto text-emerald-500/70" />
            <p className="text-sm font-semibold text-foreground">All Clear!</p>
            <p className="text-xs text-muted-foreground">
              No overdue or upcoming critical dates within 7 days.
            </p>
          </div>
        ) : (
          visible.map((item) => {
            const meta = CATEGORY_META[item.category];
            const Icon = meta.icon;
            const pill = urgencyPill(item);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setOpen(false);
                  router.push(item.href);
                }}
                className="w-full flex items-start gap-3 px-4 py-3 text-left hover:bg-muted/40 transition-colors cursor-pointer"
              >
                <div
                  className={cn(
                    "mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border",
                    meta.cls
                  )}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-bold text-foreground truncate">{item.title}</p>
                    <Badge
                      variant="outline"
                      className={cn("text-[9.5px] px-1.5 py-0 h-4 shrink-0", pill.cls)}
                    >
                      {pill.text}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-muted-foreground truncate">{item.subtitle}</p>
                  <div className="flex items-center justify-between gap-2 text-[10.5px]">
                    <span className="text-muted-foreground">
                      {meta.label}
                      {item.dueDate ? ` · ${formatDate(item.dueDate)}` : ""}
                    </span>
                    {item.amount !== null && item.amount > 0 && (
                      <span className="font-mono font-semibold text-foreground">
                        {formatCurrency(item.amount, item.currency)}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>
    </>
  );

  if (hidden) return null;

  return (
    <>
      {/* Trigger Button (bounces dynamically when alerts exist!) */}
      <div className="relative pointer-events-auto">
        {totalCount > 0 && !open && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full bg-rose-500/40 animate-ping"
          />
        )}
        <button
          type="button"
          onClick={() => {
            const next = !open;
            setOpen(next);
            if (next) void loadAlerts(false);
          }}
          aria-label={`Emergency alerts (${totalCount})`}
          title={
            totalCount > 0
              ? `${totalCount} emergency alert${totalCount === 1 ? "" : "s"}`
              : "Emergency alerts (All clear)"
          }
          className={cn(
            "relative flex h-12 w-12 items-center justify-center rounded-full shadow-xl ring-2 transition-all duration-200 cursor-pointer hover:scale-105 active:scale-95",
            totalCount > 0
              ? "bg-gradient-to-br from-rose-500 to-orange-500 text-white ring-rose-500/35 shadow-rose-500/35"
              : "bg-emerald-600 text-white ring-emerald-500/25 shadow-emerald-600/25",
            totalCount > 0 && !open && "animate-bounce"
          )}
        >
          {totalCount > 0 ? (
            <AlertTriangle className="h-5 w-5" />
          ) : (
            <ShieldCheck className="h-5 w-5" />
          )}
          {totalCount > 0 && (
            <span className="absolute -top-1.5 -right-1.5 flex min-w-5 h-5 px-1 items-center justify-center rounded-full bg-slate-900 text-[10px] font-bold text-white ring-2 ring-background shadow">
              {totalCount > 99 ? "99+" : totalCount}
            </span>
          )}
        </button>
      </div>

      {/* Alert Panel */}
      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <>
            <div
              aria-hidden="true"
              onClick={() => setOpen(false)}
              className={cn(
                "fixed z-40 bg-black/25 backdrop-blur-[1px]",
                isMobile ? "inset-x-0 top-14 bottom-0" : "inset-0"
              )}
            />
            <div
              role="dialog"
              aria-label="Emergency Alerts"
              className={cn(
                "fixed z-50 flex flex-col rounded-2xl border border-rose-500/25 bg-popover/98 backdrop-blur-xl shadow-2xl shadow-rose-500/10 overflow-hidden animate-in fade-in-0 zoom-in-95 duration-150 print:hidden",
                isMobile
                  ? "inset-x-5 top-[68px] max-h-[calc(100dvh-88px)]"
                  : "bottom-[140px] right-5 w-[400px] max-h-[480px]"
              )}
            >
              {panelContent}
            </div>
          </>,
          document.body
        )}
    </>
  );
}
