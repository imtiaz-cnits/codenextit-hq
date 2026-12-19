"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Search,
  Sun,
  Moon,
  Menu,
  ChevronLeft,
  LogOut,
  Settings,
  TrendingUp,
  Receipt,
  LifeBuoy,
} from "lucide-react";
import { Button } from "../ui/button";
import { SidebarTrigger } from "../ui/sidebar";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "../ui/command";
import { Badge } from "../ui/badge";
import { useTheme } from "../../lib/theme-context";
import { useAuth } from "../../lib/auth-context";
import { toAuthProfile, type AuthMeResponse } from "../../lib/auth-types";
import { initials } from "../../lib/format";
import { Avatar, AvatarFallback, AvatarImage } from "../ui/avatar";
import { NotificationBell } from "./notification-bell";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../ui/dropdown-menu";
import { STAFF_GROUPS } from "../shell/app-shell";

export function StaffHeader({ initialAuth = null }: { initialAuth?: AuthMeResponse | null }) {
  const { theme, toggle } = useTheme();
  const [cmdOpen, setCmdOpen] = useState(false);
  const router = useRouter();
  const { profile, signOut, canAccess, loading } = useAuth();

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

  const allItems = STAFF_GROUPS.flatMap((g) =>
    g.items.map((i) => ({ ...i, group: g.label }))
  ).filter((item) => !item.module || effectiveCanAccess(item.module));

  const quickActions = [
    {
      to: "/leads",
      label: "Add new lead",
      icon: TrendingUp,
      allowed: effectiveCanAccess("leads_pipeline"),
    },
    {
      to: "/finance/invoices",
      label: "Create invoice",
      icon: Receipt,
      allowed: effectiveCanAccess("finance_invoices"),
    },
    {
      to: "/tickets",
      label: "Open ticket",
      icon: LifeBuoy,
      allowed: effectiveCanAccess("support_tickets"),
    },
  ].filter((a) => a.allowed);

  const userProfile = profile ?? (initialAuth ? toAuthProfile(initialAuth.user) : null);
  const name = userProfile?.full_name || userProfile?.email || "User";

  return (
    <>
      <header className="sticky top-0 z-30 flex h-14 items-center border-b border-border bg-background/80 backdrop-blur-md px-4 w-full">
        <SidebarTrigger className="md:hidden">
          <Menu className="h-5 w-5" />
        </SidebarTrigger>
        <SidebarTrigger className="hidden md:flex">
          <ChevronLeft className="h-4 w-4" />
        </SidebarTrigger>

        <button
          onClick={() => setCmdOpen(true)}
          className="flex flex-1 items-center gap-2 rounded-lg border border-input bg-muted/40 px-3 h-9 text-sm text-muted-foreground hover:bg-muted transition-colors sm:max-w-md ml-2 mr-2 sm:mx-4 cursor-pointer"
        >
          <Search className="h-4 w-4 shrink-0" />
          <span className="flex-1 text-left truncate">
            <span className="hidden xs:inline">Search anything…</span>
            <span className="xs:hidden">Search</span>
          </span>
          <kbd className="hidden sm:inline-flex pointer-events-none h-5 select-none items-center gap-1 rounded border border-border bg-background px-1.5 font-mono text-[10px] font-medium text-muted-foreground shrink-0">
            <span className="text-xs">⌘</span>K
          </kbd>
        </button>

        <div className="flex-1 hidden sm:block" />

        <Button
          variant="ghost"
          size="icon"
          onClick={toggle}
          aria-label="Toggle theme"
          className="cursor-pointer"
        >
          {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </Button>

        <NotificationBell />

        <div className="h-6 w-px bg-border mx-1" />

        <div className="flex items-center">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="flex items-center gap-2 rounded-md p-1 hover:bg-sidebar-accent transition-colors cursor-pointer">
                <Avatar className="h-8 w-8 shrink-0">
                  {userProfile?.avatar_url && (
                    <AvatarImage src={userProfile.avatar_url} className="object-cover" />
                  )}
                  <AvatarFallback className="bg-primary/15 text-primary text-xs font-semibold">
                    {initials(name)}
                  </AvatarFallback>
                </Avatar>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>{name}</DropdownMenuLabel>
              {effectiveCanAccess("settings") && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={() => router.push("/settings")}
                    className="cursor-pointer"
                  >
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
        </div>
      </header>

      <CommandDialog open={cmdOpen} onOpenChange={setCmdOpen}>
        <CommandInput placeholder="Type a command or search…" />
        <CommandList>
          <CommandEmpty>No results found.</CommandEmpty>
          <CommandGroup heading="Navigation">
            {allItems.map((item) => (
              <CommandItem key={item.to} onSelect={() => go(item.to)} className="cursor-pointer">
                <item.icon className="mr-2 h-4 w-4" />
                <span>{item.label}</span>
                <Badge variant="outline" className="ml-auto text-[10px]">
                  {item.group}
                </Badge>
              </CommandItem>
            ))}
          </CommandGroup>
          {quickActions.length > 0 && (
            <>
              <CommandSeparator />
              <CommandGroup heading="Quick actions">
                {quickActions.map((action) => (
                  <CommandItem
                    key={action.to}
                    onSelect={() => go(action.to)}
                    className="cursor-pointer"
                  >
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
