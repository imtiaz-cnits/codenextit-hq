"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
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
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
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
      <div className="flex items-center justify-between gap-2 px-4 pt-3.5 pb-2.5 border-b border-border/50 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <h4 className="font-bold text-sm text-foreground truncate">Emergency Alerts</h4>
          {totalCount > 0 && (
            <Badge
              variant="outline"
              className="rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20 text-[10px] font-semibold px-2 py-0 h-5 shrink-0"
            >
              {totalCount} alert{totalCount === 1 ? "" : "s"}
            </Badge>
          )}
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
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/70 transition-colors cursor-pointer sm:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex items-center gap-2 px-4 py-2.5 border-b border-border/40 bg-muted/15 shrink-0 overflow-x-auto scrollbar-hide">
        <button
          type="button"
          onClick={() => setFilter("all")}
          className={cn(
            "inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border transition-all cursor-pointer whitespace-nowrap",
            filter === "all"
              ? "border-primary/40 bg-background text-primary shadow-sm"
              : "border-transparent text-muted-foreground hover:text-foreground hover:bg-muted/50"
          )}
        >
          All
          <span className="inline-flex min-w-4 h-4 px-1 items-center justify-center rounded-full bg-muted text-[10px] font-bold text-foreground">
            {totalCount}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setFilter("overdue")}
          className={cn(
            "inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border transition-all cursor-pointer whitespace-nowrap",
            filter === "overdue"
              ? "border-rose-500/40 bg-background text-rose-600 dark:text-rose-400 shadow-sm"
              : "border-transparent text-muted-foreground hover:text-foreground hover:bg-muted/50"
          )}
        >
          Overdue
          <span className="inline-flex min-w-4 h-4 px-1 items-center justify-center rounded-full bg-muted text-[10px] font-bold text-foreground">
            {overdueCount}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setFilter("soon")}
          className={cn(
            "inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border transition-all cursor-pointer whitespace-nowrap",
            filter === "soon"
              ? "border-amber-500/40 bg-background text-amber-600 dark:text-amber-400 shadow-sm"
              : "border-transparent text-muted-foreground hover:text-foreground hover:bg-muted/50"
          )}
        >
          Next 7d
          <span className="inline-flex min-w-4 h-4 px-1 items-center justify-center rounded-full bg-muted text-[10px] font-bold text-foreground">
            {soonCount}
          </span>
        </button>
      </div>

      <div className="flex-1 min-h-0 max-h-[360px] overflow-y-auto divide-y divide-border/45">
        {visible.length === 0 ? (
          <div className="p-8 text-center space-y-1.5">
            <ShieldCheck className="h-7 w-7 mx-auto text-emerald-500/70" />
            <p className="text-sm font-medium text-foreground">All Clear!</p>
            <p className="text-xs text-muted-foreground/75">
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
                className="w-full flex items-start gap-3 px-4 py-3.5 text-left hover:bg-muted/40 transition-colors cursor-pointer"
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
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[13px] font-bold leading-snug text-foreground truncate">
                      {item.title}
                    </p>
                    <Badge
                      variant="outline"
                      className={cn("text-[9.5px] px-1.5 py-0 h-4 shrink-0", pill.cls)}
                    >
                      {pill.text}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground truncate">{item.subtitle}</p>
                  <div className="flex items-center justify-between gap-2 text-[10.5px] pt-0.5">
                    <span className="inline-flex items-center rounded-md border border-border/70 bg-muted/60 px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide text-muted-foreground">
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

      <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-t border-border/50 bg-muted/20 shrink-0">
        <span className="text-[11px] text-muted-foreground">
          Overdue &amp; due within 7 days
        </span>
        <Link
          href="/reminders"
          onClick={() => setOpen(false)}
          className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:text-primary/80 transition-colors cursor-pointer"
        >
          View Reminders <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </>
  );

  if (hidden) return null;

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (next) void loadAlerts(false);
  };

  const triggerButton = (
    <div className="relative inline-flex items-center justify-center shrink-0">
      {totalCount > 0 && !open && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -inset-0.5 rounded-xl bg-rose-500/20 animate-pulse"
        />
      )}
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={isMobile ? () => handleOpenChange(!open) : undefined}
        aria-label={`Emergency alerts (${totalCount})`}
        aria-expanded={open}
        title={
          totalCount > 0
            ? `${totalCount} emergency alert${totalCount === 1 ? "" : "s"}`
            : "Emergency alerts (All clear)"
        }
        className={cn(
          "relative h-9 w-9 rounded-xl border transition-colors cursor-pointer",
          totalCount > 0
            ? "border-rose-500/45 bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:border-rose-500/70 hover:bg-rose-500/15"
            : "border-primary/35 bg-primary/[0.04] text-emerald-600 dark:text-emerald-400 hover:border-primary/65 hover:bg-primary/10"
        )}
      >
        {totalCount > 0 ? (
          <AlertTriangle className="h-4 w-4" />
        ) : (
          <ShieldCheck className="h-4 w-4" />
        )}
        {totalCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 flex min-w-5 h-5 px-1 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white shadow-sm ring-2 ring-background">
            {totalCount > 99 ? "99+" : totalCount}
          </span>
        )}
      </Button>
    </div>
  );

  if (isMobile) {
    return (
      <>
        {triggerButton}
        {open &&
          typeof document !== "undefined" &&
          createPortal(
            <>
              <div
                aria-hidden="true"
                onClick={() => setOpen(false)}
                className="fixed inset-x-0 top-14 bottom-0 z-40 bg-black/25 backdrop-blur-[1px]"
              />
              <div
                role="dialog"
                aria-label="Emergency Alerts"
                className="fixed inset-x-5 top-[68px] z-50 flex flex-col max-h-[calc(100dvh-88px)] rounded-2xl border border-primary/20 bg-popover/98 backdrop-blur-xl shadow-2xl shadow-primary/15 overflow-hidden animate-in fade-in-0 zoom-in-95 duration-150 print:hidden"
              >
                {panelContent}
              </div>
            </>,
            document.body
          )}
      </>
    );
  }

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>{triggerButton}</PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={8}
        collisionPadding={20}
        className="p-0 w-[400px] flex flex-col rounded-2xl border border-primary/20 bg-popover/98 backdrop-blur-xl shadow-2xl shadow-primary/10 overflow-hidden print:hidden"
      >
        {panelContent}
      </PopoverContent>
    </Popover>
  );
}
