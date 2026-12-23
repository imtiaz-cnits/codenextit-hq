"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Bell } from "lucide-react";
import {
  listMyNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationItemDto,
} from "@/app/actions/notifications";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

export function NotificationBell() {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [items, setItems] = React.useState<NotificationItemDto[]>([]);
  const [unreadCount, setUnreadCount] = React.useState(0);

  const loadNotifications = React.useCallback(async () => {
    const res = await listMyNotifications();
    if (res.ok) {
      setItems(res.data.items);
      setUnreadCount(res.data.unreadCount);
    }
  }, []);

  React.useEffect(() => {
    void loadNotifications();
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadNotifications();
      }
    }, 60000);
    return () => window.clearInterval(id);
  }, [loadNotifications]);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      void loadNotifications();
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

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="relative h-9 w-9 rounded-xl border border-primary/35 bg-primary/[0.04] hover:border-primary/65 hover:bg-primary/10 transition-colors cursor-pointer"
          aria-label="Notifications"
        >
          <Bell className="h-4 w-4" />
          {unreadCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 flex min-w-4 h-4 px-1 items-center justify-center rounded-full bg-destructive text-[10px] font-bold text-destructive-foreground">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0 rounded-2xl shadow-xl border-border">
        <div className="flex items-center justify-between border-b border-border p-3">
          <h4 className="font-semibold text-sm">Notifications</h4>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAll}
              className="text-xs text-primary hover:underline cursor-pointer"
            >
              Mark all read
            </button>
          )}
        </div>
        <div className="max-h-96 overflow-auto">
          {items.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">No notifications</p>
          ) : (
            items.map((n) => (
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
                  "flex w-full items-start gap-3 border-b border-border p-3 text-left hover:bg-muted/50 transition-colors cursor-pointer",
                  !n.read && "bg-accent/30"
                )}
              >
                <div
                  className={cn(
                    "h-2 w-2 mt-1.5 rounded-full shrink-0",
                    n.type === "warning" && "bg-warning",
                    n.type === "success" && "bg-success",
                    n.type === "error" && "bg-destructive",
                    n.type !== "warning" &&
                      n.type !== "success" &&
                      n.type !== "error" &&
                      "bg-info"
                  )}
                />
                <div className="flex-1 min-w-0 space-y-0.5">
                  <p className="text-sm font-medium leading-snug">{n.title}</p>
                  <p className="text-xs text-muted-foreground line-clamp-2">{n.body}</p>
                  <p className="text-[10px] text-muted-foreground/80">
                    {formatDate(n.createdAt)}
                  </p>
                </div>
              </div>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
