"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  LayoutDashboard, Users, UserCircle,
  Clock, CalendarDays, Wallet, FileText, Receipt, LifeBuoy, FolderLock,
  Settings, Search, Bell, Moon, Sun, LogOut, Sparkles, ChevronLeft, Menu,
  Briefcase, TrendingUp, FileSpreadsheet, Globe, Zap, CreditCard, KeyRound, MessagesSquare, X,
} from "lucide-react";
import {
  Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent, SidebarGroupLabel,
  SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarTrigger,
  SidebarHeader, SidebarFooter, useSidebar,
} from "../ui/sidebar";
import { Button } from "../ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "../ui/avatar";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "../ui/dropdown-menu";
import {
  CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator,
} from "../ui/command";
import { Badge } from "../ui/badge";
import { useTheme } from "../../lib/theme-context";
import { useAuth } from "../../lib/auth-context";
import { toAuthProfile, type AuthMeResponse } from "../../lib/auth-types";
import { initials } from "../../lib/format";
import { cn } from "../../lib/utils";
import { NotificationBell } from "../layout/notification-bell";
import { EmergencyAlertFab } from "../layout/emergency-alert-fab";
import { TopbarClock } from "../layout/topbar-clock";

interface NavItem {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  module?: string;
}

export const STAFF_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: "Overview",
    items: [{ to: "/dashboard", label: "Command Center", icon: LayoutDashboard, module: "dashboard" }],
  },
  {
    label: "Store",
    items: [
      { to: "/vault", label: "Vault", icon: FolderLock, module: "vault" },
      { to: "/notes", label: "Notes", icon: FileText, module: "notes" },
    ],
  },
  {
    label: "People",
    items: [
      { to: "/team", label: "Team", icon: UserCircle, module: "team" },
      { to: "/attendance", label: "Attendance", icon: Clock, module: "attendance" },
      { to: "/leave", label: "Leave", icon: CalendarDays, module: "leave" },
    ],
  },
  {
    label: "Infrastructure",
    items: [
      { to: "/infrastructure/generator", label: "Generator Logs", icon: Zap, module: "infrastructure_generator" },
      { to: "/domains", label: "Domain Tracker", icon: Globe, module: "domain_tracker" },
      { to: "/reminders", label: "Reminders & Renewals", icon: Bell, module: "reminders_renewals" },
      { to: "/billing/licenses", label: "Software Licenses", icon: KeyRound, module: "billing_licenses" },
    ],
  },
  {
    label: "Clients & Delivery",
    items: [
      { to: "/clients", label: "Clients", icon: Users, module: "clients" },
      { to: "/projects", label: "Project Hub", icon: MessagesSquare, module: "projects" },
      { to: "/crm/agreements", label: "Agreements", icon: FileSpreadsheet, module: "agreements" },
    ],
  },
  {
    label: "Finance",
    items: [
      { to: "/billing/services", label: "Services & Billing", icon: CreditCard, module: "billing_services" },
      { to: "/finance/quotes", label: "Quotations", icon: FileText, module: "finance_quotes" },
      { to: "/finance/invoices", label: "Invoices", icon: Receipt, module: "finance_invoices" },
      { to: "/finance/transactions", label: "Transactions Ledger", icon: Wallet, module: "finance_transactions" },
      { to: "/finance/reports", label: "Financial Reports", icon: TrendingUp, module: "finance_reports" },
    ],
  },
  {
    label: "Workspace",
    items: [
      { to: "/settings", label: "Settings", icon: Settings, module: "settings" },
    ],
  },
];

const CLIENT_NAV: NavItem[] = [
  { to: "/portal", label: "My Projects", icon: Briefcase },
  { to: "/portal/invoices", label: "Invoices", icon: Receipt },
  { to: "/portal/tickets", label: "Support", icon: LifeBuoy },
];

export function AppShell({
  children,
  variant,
  initialAuth = null,
}: {
  children: ReactNode;
  variant: "staff" | "client";
  initialAuth?: AuthMeResponse | null;
}) {
  const { hydrateAuth } = useAuth();

  useEffect(() => {
    if (initialAuth) {
      hydrateAuth(initialAuth);
    }
  }, [initialAuth, hydrateAuth]);

  return (
    <SidebarProvider>
      <div className="flex min-h-screen w-full bg-background">
        <AppSidebar variant={variant} initialAuth={initialAuth} />
        <div className="flex flex-1 flex-col min-w-0">
          <TopBar variant={variant} initialAuth={initialAuth} />
          <main className="flex-1 overflow-x-hidden">
            <div className="w-full p-5">{children}</div>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}

function AppSidebar({
  variant,
  initialAuth,
}: {
  variant: "staff" | "client";
  initialAuth?: AuthMeResponse | null;
}) {
  const pathname = usePathname();
  const { state, setOpenMobile } = useSidebar();
  const { canAccess, loading } = useAuth();
  const collapsed = state === "collapsed";

  const effectiveCanAccess = (moduleKey: string): boolean => {
    if (!loading) return canAccess(moduleKey);
    if (!initialAuth) return false;
    return initialAuth.isSuperAdmin || initialAuth.permissions.includes(moduleKey);
  };

  return (
    <Sidebar collapsible="icon" className="border-r border-sidebar-border">
      <SidebarHeader className="h-14 flex-row items-center justify-between gap-2 border-b border-white/12 px-2 py-0">
        <Link href={variant === "staff" ? "/dashboard" : "/portal"} className={cn("flex items-center gap-2 py-1.5 rounded-xl transition-colors hover:bg-white/10 min-w-0", collapsed ? "h-8 w-8 justify-center p-0" : "flex-1 px-2")}>
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/18 border border-white/25 backdrop-blur-md shadow-sm">
            <Sparkles className="h-4 w-4 text-white" />
          </div>
          {!collapsed && (
            <div className="flex flex-col leading-tight text-white min-w-0">
              <span className="font-bold text-sm tracking-tight truncate">CodeNext IT HQ</span>
              <span className="text-[10px] text-white/65 uppercase tracking-wider font-medium">
                {variant === "client" ? "Client Portal" : "Agency OS"}
              </span>
            </div>
          )}
        </Link>
        <button
          type="button"
          onClick={() => setOpenMobile(false)}
          aria-label="Close sidebar"
          className="md:hidden inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/25 bg-white/15 text-white hover:bg-white/25 transition-colors cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </SidebarHeader>

      <SidebarContent>
        {variant === "staff" ? (
          STAFF_GROUPS.map((group) => {
            const visibleItems = group.items.filter(
              (i) => !i.module || effectiveCanAccess(i.module)
            );
            if (visibleItems.length === 0) return null;

            return (
              <SidebarGroup key={group.label}>
                {!collapsed && <SidebarGroupLabel>{group.label}</SidebarGroupLabel>}
                <SidebarGroupContent>
                  <SidebarMenu>
                    {visibleItems.map((item) => {
                      const isActive =
                        pathname === item.to ||
                        (item.to !== "/dashboard" && pathname.startsWith(item.to));
                      return (
                        <SidebarMenuItem key={item.to}>
                          <SidebarMenuButton asChild isActive={isActive} tooltip={item.label} onClick={() => setOpenMobile(false)}>
                            <Link href={item.to}>
                              <item.icon className="h-4 w-4" />
                              <span>{item.label}</span>
                            </Link>
                          </SidebarMenuButton>
                        </SidebarMenuItem>
                      );
                    })}
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
            );
          })
        ) : (
          <SidebarGroup>
            {!collapsed && <SidebarGroupLabel>Portal</SidebarGroupLabel>}
            <SidebarGroupContent>
              <SidebarMenu>
                {CLIENT_NAV.map((item) => {
                  const isActive = pathname === item.to;
                  return (
                    <SidebarMenuItem key={item.to}>
                      <SidebarMenuButton asChild isActive={isActive} tooltip={item.label} onClick={() => setOpenMobile(false)}>
                        <Link href={item.to}>
                          <item.icon className="h-4 w-4" />
                          <span>{item.label}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
      </SidebarContent>

      <SidebarFooter className="border-t border-white/12 px-2 py-2">
        <UserMenu collapsed={collapsed} variant={variant} initialAuth={initialAuth} />
      </SidebarFooter>
    </Sidebar>
  );
}

function UserMenu({
  collapsed,
  variant,
  initialAuth,
}: {
  collapsed: boolean;
  variant: "staff" | "client";
  initialAuth?: AuthMeResponse | null;
}) {
  const { profile, signOut, canAccess, loading } = useAuth();
  const router = useRouter();
  const resolvedProfile = profile ?? (initialAuth ? toAuthProfile(initialAuth.user) : null);
  const name = resolvedProfile?.full_name || resolvedProfile?.email || "User";
  const canOpenSettings =
    variant === "staff" &&
    (!loading
      ? canAccess("settings")
      : Boolean(initialAuth && (initialAuth.isSuperAdmin || initialAuth.permissions.includes("settings"))));

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          className={cn(
            "flex items-center gap-2 transition-colors cursor-pointer",
            collapsed
              ? "h-9 w-9 justify-center rounded-xl p-0.5 border-2 border-primary/65 dark:border-primary/75 ring-2 ring-primary/15 bg-primary/[0.06] hover:border-primary"
              : "w-full rounded-xl p-2 bg-white/[0.08] hover:bg-white/[0.15] border border-white/12 text-white"
          )}
        >
          <Avatar className={cn("shrink-0", collapsed ? "h-full w-full rounded-[9px]" : "h-8 w-8 ring-2 ring-white/25")}>
            {resolvedProfile?.avatar_url && <AvatarImage src={resolvedProfile.avatar_url} className="object-cover" />}
            <AvatarFallback className={cn("text-xs", collapsed ? "bg-primary/15 text-primary rounded-[9px] font-semibold" : "bg-white text-[#4941CC] font-bold")}>
              {initials(name)}
            </AvatarFallback>
          </Avatar>
          {!collapsed && (
            <div className="flex flex-col items-start min-w-0 flex-1">
              <span className="text-xs font-semibold text-white truncate w-full text-left">{name}</span>
              <span className="text-[10px] text-white/70 truncate w-full text-left">
                {resolvedProfile?.designation || resolvedProfile?.email}
              </span>
            </div>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-56 rounded-2xl border-2 border-primary/55 dark:border-primary/65 shadow-lg shadow-primary/15 bg-popover/95 backdrop-blur-md"
      >
        <DropdownMenuLabel>{name}</DropdownMenuLabel>
        {canOpenSettings && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => router.push("/settings")} className="cursor-pointer">
              <Settings className="mr-2 h-4 w-4" /> Settings
            </DropdownMenuItem>
          </>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={async () => {
            await signOut();
            router.refresh();
            router.push("/login");
          }}
          className="text-destructive focus:text-destructive cursor-pointer"
        >
          <LogOut className="mr-2 h-4 w-4" /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function TopBar({
  variant,
  initialAuth,
}: {
  variant: "staff" | "client";
  initialAuth?: AuthMeResponse | null;
}) {
  const { theme, toggle } = useTheme();
  const [cmdOpen, setCmdOpen] = useState(false);
  const router = useRouter();
  const { canAccess, loading } = useAuth();

  const effectiveCanAccess = (moduleKey: string): boolean => {
    if (!loading) return canAccess(moduleKey);
    if (!initialAuth) return false;
    return initialAuth.isSuperAdmin || initialAuth.permissions.includes(moduleKey);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setCmdOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const go = (to: string) => {
    setCmdOpen(false);
    router.push(to);
  };

  const allItems =
    variant === "staff"
      ? STAFF_GROUPS.flatMap((g) => g.items.map((i) => ({ ...i, group: g.label }))).filter(
          (item) => !item.module || effectiveCanAccess(item.module)
        )
      : CLIENT_NAV.map((i) => ({ ...i, group: "Portal" }));

  const staffQuickActions =
    variant === "staff"
      ? [
          { to: "/finance/invoices", label: "Create invoice", icon: Receipt, allowed: effectiveCanAccess("finance_invoices") },
        ].filter((a) => a.allowed)
      : [];

  return (
    <>
      <header className="sticky top-0 z-30 flex h-14 items-center border-b border-border bg-background/80 backdrop-blur-md px-4">
        <SidebarTrigger className="md:hidden">
          <Menu className="h-5 w-5" />
        </SidebarTrigger>
        <SidebarTrigger className="hidden md:flex">
          <ChevronLeft className="h-4 w-4" />
        </SidebarTrigger>

        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => setCmdOpen(true)}
          aria-label="Search"
          className="sm:hidden h-9 w-9 ml-2 rounded-xl border border-primary/35 bg-primary/[0.04] hover:border-primary/65 hover:bg-primary/10 transition-colors cursor-pointer shrink-0"
        >
          <Search className="h-4 w-4" />
        </Button>

        <button
          onClick={() => setCmdOpen(true)}
          className="hidden sm:flex flex-1 items-center gap-2 rounded-lg border border-input bg-muted/40 px-3 h-9 text-sm text-muted-foreground hover:bg-muted transition-colors sm:max-w-md sm:mx-4 cursor-pointer"
        >
          <Search className="h-4 w-4 shrink-0" />
          <span className="flex-1 text-left truncate">Search anything…</span>
          <kbd className="inline-flex pointer-events-none h-5 select-none items-center gap-1 rounded border border-border bg-background px-1.5 font-mono text-[10px] font-medium text-muted-foreground shrink-0">
            <span className="text-xs">⌘</span>K
          </kbd>
        </button>

        <div className="flex-1" />

        <div className="flex items-center gap-2 shrink-0">
          {variant === "staff" && <EmergencyAlertFab />}
          <TopbarClock />

          <Button
            variant="ghost"
            size="icon"
            onClick={toggle}
            aria-label="Toggle theme"
            className="h-9 w-9 rounded-xl border border-primary/35 bg-primary/[0.04] hover:border-primary/65 hover:bg-primary/10 transition-colors cursor-pointer"
          >
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>

          <NotificationBell />

          <div className="h-6 w-px bg-primary/25 mx-0.5" />
          <div className="flex items-center">
            <UserMenu collapsed={true} variant={variant} initialAuth={initialAuth} />
          </div>
        </div>
      </header>

      <CommandDialog open={cmdOpen} onOpenChange={setCmdOpen}>
        <CommandInput placeholder="Type a command or search…" />
        <CommandList>
          <CommandEmpty>No results found.</CommandEmpty>
          <CommandGroup heading="Navigation">
            {allItems.map((item) => (
              <CommandItem key={item.to} onSelect={() => go(item.to)}>
                <item.icon className="mr-2 h-4 w-4" />
                <span>{item.label}</span>
                <Badge variant="outline" className="ml-auto text-[10px]">{item.group}</Badge>
              </CommandItem>
            ))}
          </CommandGroup>
          {staffQuickActions.length > 0 && (
            <>
              <CommandSeparator />
              <CommandGroup heading="Quick actions">
                {staffQuickActions.map((action) => (
                  <CommandItem key={action.to} onSelect={() => go(action.to)}>
                    <action.icon className="mr-2 h-4 w-4" /> {action.label}
                  </CommandItem>
                ))}
              </CommandGroup>
            </>
          )}
        </CommandList>
      </CommandDialog>
    </>
  );
}
