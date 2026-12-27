"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Sparkles, Settings, LogOut, X } from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarFooter,
  SidebarHeader,
  useSidebar,
} from "../ui/sidebar";
import { Avatar, AvatarFallback, AvatarImage } from "../ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../ui/dropdown-menu";
import { useAuth } from "../../lib/auth-context";
import { toAuthProfile, type AuthMeResponse } from "../../lib/auth-types";
import { initials } from "../../lib/format";
import { cn } from "../../lib/utils";
import { STAFF_GROUPS } from "../shell/app-shell";

export function StaffSidebar({ initialAuth = null }: { initialAuth?: AuthMeResponse | null }) {
  const pathname = usePathname();
  const { state, setOpenMobile } = useSidebar();
  const { canAccess, profile, signOut, loading } = useAuth();
  const router = useRouter();

  const collapsed = state === "collapsed";

  const userProfile = profile ?? (initialAuth ? toAuthProfile(initialAuth.user) : null);
  const name = userProfile?.full_name || userProfile?.email || "User";

  const effectiveCanAccess = (moduleKey: string): boolean => {
    if (!loading) return canAccess(moduleKey);
    if (!initialAuth) return false;
    return initialAuth.isSuperAdmin || initialAuth.permissions.includes(moduleKey);
  };

  return (
    <Sidebar collapsible="icon" className="border-r border-sidebar-border">
      <SidebarHeader className="h-14 flex-row items-center justify-between gap-2 border-b border-white/12 px-2 py-0">
        <Link
          href="/dashboard"
          className={cn(
            "flex items-center gap-2 py-1.5 rounded-xl transition-colors hover:bg-white/10 min-w-0",
            collapsed ? "h-8 w-8 justify-center p-0" : "flex-1 px-2"
          )}
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/18 border border-white/25 backdrop-blur-md shadow-sm">
            <Sparkles className="h-4 w-4 text-white" />
          </div>
          {!collapsed && (
            <div className="flex flex-col leading-tight text-white min-w-0">
              <span className="font-bold text-sm tracking-tight truncate">CodeNext IT HQ</span>
              <span className="text-[10px] text-white/65 uppercase tracking-wider font-medium">
                Agency OS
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
        {STAFF_GROUPS.map((group) => {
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
                      (item.to !== "/dashboard" && pathname.startsWith(`${item.to}/`));
                    return (
                      <SidebarMenuItem key={item.to}>
                        <SidebarMenuButton
                          asChild
                          isActive={isActive}
                          tooltip={item.label}
                          onClick={() => setOpenMobile(false)}
                        >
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
        })}
      </SidebarContent>

      <SidebarFooter className="border-t border-white/12 px-2 py-2">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              className={cn(
                "flex items-center gap-2 rounded-xl transition-colors cursor-pointer bg-white/[0.08] hover:bg-white/[0.15] border border-white/12 text-white",
                collapsed ? "h-9 w-9 justify-center p-0" : "w-full p-2"
              )}
            >
              <Avatar className="h-8 w-8 shrink-0 ring-2 ring-white/25">
                {userProfile?.avatar_url && (
                  <AvatarImage src={userProfile.avatar_url} className="object-cover" />
                )}
                <AvatarFallback className="bg-white text-[#4941CC] text-xs font-bold">
                  {initials(name)}
                </AvatarFallback>
              </Avatar>
              {!collapsed && (
                <div className="flex flex-col items-start min-w-0 flex-1">
                  <span className="text-xs font-semibold text-white truncate w-full text-left">{name}</span>
                  <span className="text-[10px] text-white/70 truncate w-full text-left">
                    {userProfile?.designation || userProfile?.email}
                  </span>
                </div>
              )}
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
      </SidebarFooter>
    </Sidebar>
  );
}
