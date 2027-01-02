"use client";

import { useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import { toast } from "sonner";
import { useAuth } from "../../lib/auth-context";
import type { AuthMeResponse } from "../../lib/auth-types";
import { Preloader } from "../ui/preloader";
import { STAFF_GROUPS } from "../shell/app-shell";

const EXPLICIT_ALLOWED_STAFF_PATHS = ["/dashboard", "/settings"];

const SORTED_NAV_ITEMS = STAFF_GROUPS.flatMap((g) => g.items).sort(
  (a, b) => b.to.length - a.to.length
);

function findMatchingNavItem(pathname: string) {
  return SORTED_NAV_ITEMS.find((item) => {
    if (item.to === "/dashboard") return pathname === "/dashboard" || pathname === "/";
    return pathname === item.to || pathname.startsWith(`${item.to}/`);
  });
}

export function StaffGuard({
  children,
  initialAuth = null,
}: {
  children: React.ReactNode;
  initialAuth?: AuthMeResponse | null;
}) {
  const {
    loading,
    isAuthenticated,
    isStaff,
    isClient,
    isSuperAdmin,
    canAccess,
    hydrateAuth,
  } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (initialAuth) {
      hydrateAuth(initialAuth);
    }
  }, [initialAuth, hydrateAuth]);

  // Use SSR-verified snapshot immediately while client AuthProvider settles, eliminating loading flash
  const useFallback = loading && Boolean(initialAuth);
  const effectiveLoading = loading && !initialAuth;
  const effectiveAuthenticated = useFallback ? Boolean(initialAuth) : isAuthenticated;
  const effectiveIsStaff = useFallback ? Boolean(initialAuth?.isStaff) : isStaff;
  const effectiveIsClient = useFallback ? Boolean(initialAuth?.isClient) : isClient;
  const effectiveIsSuperAdmin = useFallback ? Boolean(initialAuth?.isSuperAdmin) : isSuperAdmin;
  const effectiveCanAccess = (moduleKey: string): boolean => {
    if (useFallback && initialAuth) {
      return initialAuth.isSuperAdmin || initialAuth.permissions.includes(moduleKey);
    }
    return canAccess(moduleKey);
  };

  const matchingItem = findMatchingNavItem(pathname);
  const isExplicitlyAllowed = EXPLICIT_ALLOWED_STAFF_PATHS.some(
    (allowed) => pathname === allowed || pathname.startsWith(`${allowed}/`)
  );
  const isDeniedByModule = Boolean(
    matchingItem?.module && !effectiveCanAccess(matchingItem.module)
  );
  const isDeniedByDefault = !matchingItem && !isExplicitlyAllowed && !effectiveIsSuperAdmin;
  const isUnauthorizedStaffRoute =
    effectiveIsStaff && (isDeniedByModule || isDeniedByDefault);

  useEffect(() => {
    if (effectiveLoading) return;

    if (!effectiveAuthenticated) {
      router.push("/login");
    } else if (effectiveIsClient && !effectiveIsStaff) {
      router.push("/portal");
    } else if (!effectiveIsStaff) {
      router.push("/login?reason=unauthorized");
    } else if (isUnauthorizedStaffRoute && pathname !== "/dashboard") {
      router.push("/dashboard");
      toast.error("Access Denied: You do not have permission to view this resource.");
    }
  }, [
    effectiveLoading,
    effectiveAuthenticated,
    effectiveIsStaff,
    effectiveIsClient,
    isUnauthorizedStaffRoute,
    pathname,
    router,
  ]);

  if (effectiveLoading || !effectiveAuthenticated || !effectiveIsStaff) {
    return <Preloader message="Authenticating session..." />;
  }

  if (isUnauthorizedStaffRoute && pathname !== "/dashboard") {
    return <Preloader message="Redirecting to Dashboard..." />;
  }

  return <>{children}</>;
}
