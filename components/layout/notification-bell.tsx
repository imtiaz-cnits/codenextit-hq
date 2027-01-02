"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  CheckCheck,
  CheckCircle2,
  Info,
  RefreshCw,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import {
  clearReadNotifications,
  listMyNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationItemDto,
} from "@/app/actions/notifications";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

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

function formatNotifTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const datePart = d.toLocaleDateString("en-GB", {
    timeZone: "Asia/Dhaka",
    day: "numeric",
    month: "short",
  });
  const timePart = d.toLocaleTimeString("en-US", {
    timeZone: "Asia/Dhaka",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
  return `${datePart}, ${timePart}`;
}

function getNotifMeta(n: NotificationItemDto) {
  const lower = `${n.title} ${n.body}`.toLowerCase();
  const isError = n.type === "error" || lower.includes("overdue") || lower.includes("suspend");
  const isWarn = n.type === "warning" || lower.includes("pending") || lower.includes("alert");
  const isSuccess = n.type === "success" || lower.includes("approved") || lower.includes("paid");

  const primaryTag = lower.includes("invoice") || lower.includes("payment")
    ? "FINANCE"
    : lower.includes("leave") || lower.includes("clock") || lower.includes("attendance")
      ? "HR"
      : lower.includes("ticket") || lower.includes("support")
        ? "SUPPORT"
        : lower.includes("security") || lower.includes("role") || lower.includes("login")
          ? "SECURITY"
          : lower.includes("license") || lower.includes("domain")
            ? "INFRA"
            : "GENERAL";

  if (isError) {
    return {
      icon: AlertTriangle,
      iconWrap: "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20",
      tagCls: "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20",
      primaryTag,
      secondaryTag: "URGENT",
    };
  }
  if (isWarn) {
    return {
      icon: ShieldAlert,
      iconWrap: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20",
      tagCls: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20",
      primaryTag,
      secondaryTag: "ACTION",
    };
  }
  if (isSuccess) {
    return {
      icon: CheckCircle2,
      iconWrap: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20",
      tagCls: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20",
      primaryTag,
      secondaryTag: null,
    };
  }
  return {
    icon: Info,
    iconWrap: "bg-primary/10 text-primary border-primary/20",
    tagCls: "bg-primary/10 text-primary border-primary/20",
    primaryTag,
    secondaryTag: null,
  };
}

export function NotificationBell() {
  const router = useRouter();
  const isMobile = React.useSyncExternalStore(
    subscribeMobile,
    getMobileSnapshot,
    getServerMobileSnapshot
  );
  const [open, setOpen] = React.useState(false);
  const [filterTab, setFilterTab] = React.useState<"all" | "unread">("all");
  const [items, setItems] = React.useState<NotificationItemDto[]>([]);
  const [unreadCount, setUnreadCount] = React.useState(0);
  const [refreshing, setRefreshing] = React.useState(false);
  const [clearing, setClearing] = React.useState(false);

  const loadNotifications = React.useCallback(async (spin = false) => {
    if (spin) setRefreshing(true);
    try {
      const res = await listMyNotifications();
      if (res.ok) {
        setItems(res.data.items);
        setUnreadCount(res.data.unreadCount);
      }
    } finally {
      if (spin) setRefreshing(false);
    }
  }, []);

  React.useEffect(() => {
    const initId = window.setTimeout(() => {
      void loadNotifications(false);
    }, 0);
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadNotifications(false);
      }
    }, 60000);
    return () => {
      window.clearTimeout(initId);
      window.clearInterval(id);
    };
  }, [loadNotifications]);

  React.useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      void loadNotifications(false);
    }
  };

  const handleClickItem = (n: NotificationItemDto) => {
    setOpen(false);
    if (!n.read) {
      setItems((prev) =>
        prev.map((item) => (item.id === n.id ? { ...item, read: true } : item))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
      void markNotificationRead(n.id);
    }

    if (n.link) {
      router.push(n.link);
    } else if (n.title.toLowerCase().includes("leave")) {
      router.push("/leave");
    } else if (n.title.toLowerCase().includes("clock")) {
      router.push("/attendance");
    }
  };

  const handleMarkAll = () => {
    setItems((prev) => prev.map((item) => ({ ...item, read: true })));
    setUnreadCount(0);
    void markAllNotificationsRead();
  };

  const handleClearRead = async () => {
    setClearing(true);
    try {
      const res = await clearReadNotifications();
      if (res.ok) {
        setItems((prev) => prev.filter((item) => !item.read));
      }
    } finally {
      setClearing(false);
    }
  };

  const visibleItems =
    filterTab === "unread" ? items.filter((item) => !item.read) : items;
  const hasReadItems = items.some((item) => item.read);

  const panelBody = (
    <>
      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-4 pt-3.5 pb-2.5 border-b border-border/50 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <h4 className="font-bold text-sm text-foreground">Notifications</h4>
          {unreadCount > 0 && (
            <Badge
              variant="outline"
              className="rounded-full bg-primary/10 text-primary border-primary/20 text-[10px] font-semibold px-2 py-0 h-5 shrink-0"
            >
              {unreadCount} new
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAll}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:text-primary/80 transition-colors cursor-pointer px-1.5 py-1 rounded-lg hover:bg-primary/10"
            >
              <CheckCheck className="h-3.5 w-3.5" /> Mark all read
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadNotifications(true)}
            aria-label="Refresh notifications"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/70 transition-colors cursor-pointer"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", refreshing && "animate-spin")} />
          </button>
        </div>
      </div>

      {/* Filter Pills: All / Unread */}
      <div className="flex items-center gap-2 px-4 py-2.5 border-b border-border/40 bg-muted/15 shrink-0">
        <button
          type="button"
          onClick={() => setFilterTab("all")}
          className={cn(
            "inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer border",
            filterTab === "all"
              ? "border-primary/40 bg-background text-primary shadow-sm"
              : "border-transparent text-muted-foreground hover:text-foreground hover:bg-muted/50"
          )}
        >
          All
        </button>
        <button
          type="button"
          onClick={() => setFilterTab("unread")}
          className={cn(
            "inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer border",
            filterTab === "unread"
              ? "border-primary/40 bg-background text-primary shadow-sm"
              : "border-transparent text-muted-foreground hover:text-foreground hover:bg-muted/50"
          )}
        >
          Unread
          <span className="inline-flex min-w-4 h-4 px-1 items-center justify-center rounded-full bg-muted text-[10px] font-bold text-foreground">
            {unreadCount}
          </span>
        </button>
      </div>

      {/* Notification List */}
      <div className="flex-1 min-h-0 max-h-[360px] overflow-y-auto divide-y divide-border/45">
        {visibleItems.length === 0 ? (
          <div className="p-8 text-center space-y-1.5">
            <Bell className="h-7 w-7 mx-auto text-muted-foreground/45" />
            <p className="text-sm font-medium text-muted-foreground">
              {filterTab === "unread" ? "All caught up!" : "No notifications"}
            </p>
            <p className="text-xs text-muted-foreground/75">
              {filterTab === "unread"
                ? "No unread alerts waiting right now."
                : "Updates and alerts will appear here."}
            </p>
          </div>
        ) : (
          visibleItems.map((n) => {
            const meta = getNotifMeta(n);
            const Icon = meta.icon;
            return (
              <div
                key={n.id}
                role="button"
                tabIndex={0}
                onClick={() => handleClickItem(n)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    handleClickItem(n);
                  }
                }}
                className={cn(
                  "flex w-full items-start gap-3 px-4 py-3.5 text-left hover:bg-muted/40 transition-colors cursor-pointer",
                  !n.read && "bg-primary/[0.03]"
                )}
              >
                <div
                  className={cn(
                    "mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border",
                    meta.iconWrap
                  )}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {!n.read && (
                      <span className="h-2 w-2 rounded-full bg-primary shrink-0" />
                    )}
                    <p className="text-[13px] font-bold leading-snug text-foreground truncate">
                      {n.title}
                    </p>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed line-clamp-2">
                    {n.body}
                  </p>
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={cn(
                          "inline-flex items-center rounded-md border px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wide",
                          meta.tagCls
                        )}
                      >
                        {meta.primaryTag}
                      </span>
                      {meta.secondaryTag && (
                        <span className="inline-flex items-center rounded-md border border-border/70 bg-muted/60 px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide text-muted-foreground">
                          {meta.secondaryTag}
                        </span>
                      )}
                    </div>
                    <span className="text-[10.5px] text-muted-foreground/85 whitespace-nowrap shrink-0">
                      {formatNotifTimestamp(n.createdAt)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-t border-border/50 bg-muted/20 shrink-0">
        <button
          type="button"
          disabled={!hasReadItems || clearing}
          onClick={() => void handleClearRead()}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-destructive disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
        >
          <Trash2 className="h-3.5 w-3.5" />
          {clearing ? "Clearing..." : "Clear read"}
        </button>
        <Link
          href="/dashboard"
          onClick={() => setOpen(false)}
          className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:text-primary/80 transition-colors cursor-pointer"
        >
          View Dashboard <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </>
  );

  const triggerButton = (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      onClick={isMobile ? () => handleOpenChange(!open) : undefined}
      className="relative h-9 w-9 rounded-xl border border-primary/35 bg-primary/[0.04] hover:border-primary/65 hover:bg-primary/10 transition-colors cursor-pointer"
      aria-label="Notifications"
      aria-expanded={open}
    >
      <Bell className="h-4 w-4" />
      {unreadCount > 0 && (
        <span className="absolute -top-1.5 -right-1.5 flex min-w-5 h-5 px-1 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white shadow-sm ring-2 ring-background">
          {unreadCount > 99 ? "99+" : unreadCount}
        </span>
      )}
    </Button>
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
                aria-label="Notifications"
                className="fixed inset-x-5 top-[68px] z-50 flex flex-col max-h-[calc(100dvh-88px)] rounded-2xl border border-primary/20 bg-popover/98 backdrop-blur-xl shadow-2xl shadow-primary/15 overflow-hidden animate-in fade-in-0 zoom-in-95 duration-150"
              >
                {panelBody}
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
        className="p-0 w-[400px] flex flex-col rounded-2xl border border-primary/20 bg-popover/98 backdrop-blur-xl shadow-2xl shadow-primary/10 overflow-hidden"
      >
        {panelBody}
      </PopoverContent>
    </Popover>
  );
}
