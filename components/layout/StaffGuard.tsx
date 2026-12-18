"use client";

import { useAuth } from "../../lib/auth-context";
import { useRouter, usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Preloader } from "../ui/preloader";
import { STAFF_GROUPS } from "../shell/app-shell";
import { toast } from "sonner";

const EXPLICIT_ALLOWED_STAFF_PATHS = ["/dashboard", "/settings"];

function findMatchingNavItem(pathname: string) {
  return STAFF_GROUPS.flatMap((g) => g.items).find((item) => {
    if (item.to === "/dashboard") return pathname === "/dashboard" || pathname === "/";
    return pathname === item.to || pathname.startsWith(`${item.to}/`);
  });
}

export function StaffGuard({ children }: { children: React.ReactNode }) {
  const { loading, isAuthenticated, isStaff, isClient, hasRole, canAccess } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const isSuperAdmin = hasRole("super_admin");

  const [minLoading, setMinLoading] = useState(true);

  useEffect(() => {
    const isDashboard = pathname === "/dashboard" || pathname === "/";
    const hasSeen = sessionStorage.getItem("cnit_has_seen_preloader");

    if (isDashboard && !hasSeen) {
      const timer = setTimeout(() => {
        setMinLoading(false);
        sessionStorage.setItem("cnit_has_seen_preloader", "true");
      }, 2000);
      return () => clearTimeout(timer);
    } else {
      setMinLoading(false);
    }
  }, [pathname]);

  const matchingItem = findMatchingNavItem(pathname);
  const isExplicitlyAllowed = EXPLICIT_ALLOWED_STAFF_PATHS.some(
    (allowed) => pathname === allowed || pathname.startsWith(`${allowed}/`)
  );
  const isDeniedByModule = Boolean(matchingItem?.module && !canAccess(matchingItem.module));
  const isDeniedByDefault = !matchingItem && !isExplicitlyAllowed && !isSuperAdmin;
  const isUnauthorizedStaffRoute = isStaff && (isDeniedByModule || isDeniedByDefault);

  useEffect(() => {
    if (!loading && !minLoading) {
      if (!isAuthenticated) {
        router.push("/login");
      } else if (isClient && !isStaff) {
        router.push("/portal");
      } else if (!isStaff) {
        // Block zero-role or unassigned authenticated users from all staff routes
        router.push("/login?reason=unauthorized");
      } else if (isUnauthorizedStaffRoute) {
        if (pathname !== "/dashboard") {
          router.push("/dashboard");
          toast.error("Access Denied: You do not have permission to view this resource.");
        }
      }
    }
  }, [loading, minLoading, isAuthenticated, isStaff, isClient, isUnauthorizedStaffRoute, pathname, router]);

  if (loading || minLoading || !isAuthenticated || !isStaff) {
    return <Preloader message="Authenticating session..." />;
  }

  // Also check inline to prevent rendering of unauthorized page content during redirect transition
  if (isUnauthorizedStaffRoute && pathname !== "/dashboard") {
    return <Preloader message="Redirecting to Dashboard..." />;
  }

  return <>{children}</>;
}
