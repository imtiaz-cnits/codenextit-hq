"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  FileSpreadsheet,
  FileText,
  Plus,
  Receipt,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import type { AuthMeResponse } from "@/lib/auth-types";
import { cn } from "@/lib/utils";
import { FloatingProjectChat } from "./floating-project-chat";

interface QuickActionItem {
  label: string;
  href: string;
  moduleKey: string;
  icon: LucideIcon;
  circleClass: string;
}

const QUICK_ACTIONS: QuickActionItem[] = [
  {
    label: "Quotations",
    href: "/finance/quotes",
    moduleKey: "finance_quotes",
    icon: FileSpreadsheet,
    circleClass: "bg-violet-600 hover:bg-violet-700 text-white",
  },
  {
    label: "Notes",
    href: "/notes",
    moduleKey: "notes",
    icon: FileText,
    circleClass: "bg-amber-500 hover:bg-amber-600 text-white",
  },
  {
    label: "Transaction",
    href: "/finance/transactions",
    moduleKey: "finance_transactions",
    icon: Wallet,
    circleClass: "bg-sky-600 hover:bg-sky-700 text-white",
  },
  {
    label: "Invoice",
    href: "/finance/invoices",
    moduleKey: "finance_invoices",
    icon: Receipt,
    circleClass: "bg-emerald-600 hover:bg-emerald-700 text-white",
  },
];

export function QuickActionFab({
  initialAuth,
}: {
  initialAuth: AuthMeResponse;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const isProjectChatPage = /^\/projects\/[^/]+$/.test(pathname ?? "");
  const { canAccess, loading } = useAuth();
  const [open, setOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const effectiveCanAccess = (moduleKey: string): boolean => {
    if (!loading) return canAccess(moduleKey);
    return initialAuth.isSuperAdmin || initialAuth.permissions.includes(moduleKey);
  };

  const visibleActions = QUICK_ACTIONS.filter((item) =>
    effectiveCanAccess(item.moduleKey)
  );

  if (visibleActions.length === 0) return null;

  return (
    <>
      {/* Subtle click-outside backdrop when menu is expanded */}
      <div
        aria-hidden="true"
        onClick={() => setOpen(false)}
        className={cn(
          "fixed inset-0 z-40 bg-black/15 backdrop-blur-[1px] transition-opacity duration-200 print:hidden",
          open ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
        )}
      />

      <div
        className={cn(
          "fixed bottom-5 right-5 z-50 flex-col items-end gap-3 pointer-events-none print:hidden",
          isProjectChatPage || chatOpen ? "hidden lg:flex" : "flex"
        )}
      >
        {/* Stacked Animated Quick Actions */}
        <div
          className={cn(
            "flex flex-col items-end gap-2.5",
            open ? "pointer-events-auto" : "pointer-events-none"
          )}
          aria-hidden={!open}
        >
          {visibleActions.map((item, idx) => {
            const Icon = item.icon;
            // Bottom-most item appears first (reverse stagger)
            const reverseIdx = visibleActions.length - 1 - idx;
            const delayMs = open ? reverseIdx * 45 : idx * 25;

            return (
              <button
                key={item.href}
                type="button"
                tabIndex={open ? 0 : -1}
                onClick={() => {
                  setOpen(false);
                  router.push(item.href);
                }}
                style={{ transitionDelay: `${delayMs}ms` }}
                className={cn(
                  "group flex items-center gap-2.5 cursor-pointer transition-all duration-200 ease-out focus:outline-none",
                  open
                    ? "opacity-100 translate-y-0 scale-100"
                    : "opacity-0 translate-y-3 scale-90"
                )}
              >
                <span className="rounded-xl bg-slate-900 dark:bg-card px-3.5 py-2 text-xs font-semibold text-white dark:text-foreground border border-primary/25 shadow-lg shadow-slate-950/25 whitespace-nowrap group-hover:-translate-x-0.5 transition-transform">
                  {item.label}
                </span>
                <span
                  className={cn(
                    "flex h-11 w-11 items-center justify-center rounded-full shadow-lg ring-2 ring-white/80 dark:ring-background transition-transform duration-150 group-hover:scale-110 shrink-0",
                    item.circleClass
                  )}
                >
                  <Icon className="h-4.5 w-4.5" />
                </span>
              </button>
            );
          })}
        </div>

        {/* Floating WhatsApp-Style Project Chat Button (directly above Quick Action button) */}
        <FloatingProjectChat
          hidden={open}
          allowed={effectiveCanAccess("projects")}
          onOpenChange={setChatOpen}
        />

        {/* Main Floating Toggle Button */}
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-label={open ? "Close quick actions" : "Open quick actions"}
          aria-expanded={open}
          className={cn(
            "flex h-[52px] w-[52px] items-center justify-center rounded-full shadow-xl ring-2 ring-primary/30 transition-all duration-200 cursor-pointer hover:scale-105 active:scale-95 pointer-events-auto",
            open
              ? "bg-slate-900 text-white shadow-slate-950/35"
              : "gradient-primary text-primary-foreground shadow-primary/35"
          )}
        >
          <Plus
            className={cn(
              "h-6 w-6 transition-transform duration-200",
              open && "rotate-45"
            )}
          />
        </button>
      </div>
    </>
  );
}
