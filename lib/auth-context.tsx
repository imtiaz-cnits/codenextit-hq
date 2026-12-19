"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { signOut as betterAuthSignOut, useSession } from "./auth-client";
import {
  toAuthProfile,
  toAuthUser,
  type AppRole,
  type AuthMeResponse,
  type AuthProfile,
  type AuthSession,
  type AuthUser,
} from "./auth-types";

export type { AppRole, AuthMeResponse, AuthProfile, AuthSession, AuthUser };

export interface AuthContextValue {
  user: AuthUser | null;
  session: AuthSession | null;
  profile: AuthProfile | null;
  roles: AppRole[];
  permissions: string[];
  loading: boolean;
  isAuthenticated: boolean;
  isStaff: boolean;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  isClient: boolean;
  clientId: string | null;
  hasRole: (role: AppRole) => boolean;
  hasAnyRole: (roles: AppRole[]) => boolean;
  canAccess: (module: string) => boolean;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
  hydrateAuth: (data: AuthMeResponse) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function fetchAuthMe(): Promise<AuthMeResponse | null> {
  const res = await fetch("/api/auth/me", {
    method: "GET",
    credentials: "include",
    cache: "no-store",
  });

  if (res.status === 401 || res.status === 403) {
    return null;
  }

  if (!res.ok) {
    throw new Error(`Failed to resolve session (${res.status})`);
  }

  return (await res.json()) as AuthMeResponse;
}

export function AuthProvider({
  children,
  initialAuth = null,
}: {
  children: ReactNode;
  initialAuth?: AuthMeResponse | null;
}) {
  const { data: betterSession, isPending: sessionPending } = useSession();

  const [authData, setAuthData] = useState<AuthMeResponse | null>(initialAuth);
  const [loading, setLoading] = useState<boolean>(!initialAuth);
  const hydratedRef = useRef<boolean>(Boolean(initialAuth));
  const lastFetchedUserIdRef = useRef<string | null>(initialAuth?.user.id ?? null);

  const loadFromServer = useCallback(async () => {
    try {
      const data = await fetchAuthMe();
      setAuthData(data);
      lastFetchedUserIdRef.current = data?.user.id ?? null;
    } catch (error) {
      console.error("Error loading authenticated session:", error);
    } finally {
      setLoading(false);
    }
  }, []);

  const hydrateAuth = useCallback((data: AuthMeResponse) => {
    hydratedRef.current = true;
    lastFetchedUserIdRef.current = data.user.id;
    setAuthData((prev) => {
      if (
        prev &&
        prev.user.id === data.user.id &&
        prev.user.name === data.user.name &&
        prev.user.email === data.user.email &&
        prev.user.image === data.user.image &&
        prev.user.designation === data.user.designation &&
        prev.clientId === data.clientId &&
        prev.roles.length === data.roles.length &&
        prev.permissions.length === data.permissions.length &&
        prev.roles.every((r, idx) => r === data.roles[idx]) &&
        prev.permissions.every((p, idx) => p === data.permissions[idx])
      ) {
        return prev;
      }
      return data;
    });
    setLoading(false);
  }, []);

  const betterUserId = betterSession?.user?.id ?? null;

  useEffect(() => {
    if (sessionPending) return;

    if (betterUserId) {
      if (lastFetchedUserIdRef.current !== betterUserId) {
        void loadFromServer();
      } else {
        setLoading(false);
      }
      return;
    }

    // If not already hydrated by an SSR layout in this navigation, verify via /api/auth/me
    // (guards against origin/port mismatch on Better Auth client baseURL).
    if (!hydratedRef.current) {
      void loadFromServer();
    } else {
      setLoading(false);
    }
  }, [betterUserId, sessionPending, loadFromServer]);

  const handleSignOut = useCallback(async () => {
    try {
      await betterAuthSignOut();
    } finally {
      hydratedRef.current = false;
      lastFetchedUserIdRef.current = null;
      setAuthData(null);
      setLoading(false);
    }
  }, []);

  const refresh = useCallback(async () => {
    await loadFromServer();
  }, [loadFromServer]);

  const value = useMemo<AuthContextValue>(() => {
    const user = authData ? toAuthUser(authData.user) : null;
    const profile = authData ? toAuthProfile(authData.user) : null;
    const session: AuthSession | null = authData
      ? {
          id: betterSession?.session?.id ?? authData.user.id,
          userId: authData.user.id,
          expiresAt: betterSession?.session?.expiresAt,
        }
      : null;

    const roles = authData?.roles ?? [];
    const permissions = authData?.permissions ?? [];
    const isSuperAdmin = authData?.isSuperAdmin ?? false;
    const isAdmin = authData?.isAdmin ?? false;
    const isStaff = authData?.isStaff ?? false;
    const isClient = authData?.isClient ?? false;
    const clientId = authData?.clientId ?? null;

    return {
      user,
      session,
      profile,
      roles,
      permissions,
      loading,
      isAuthenticated: Boolean(authData),
      isStaff,
      isAdmin,
      isSuperAdmin,
      isClient,
      clientId,
      hasRole: (role) => roles.includes(role),
      hasAnyRole: (targetRoles) => targetRoles.some((r) => roles.includes(r)),
      canAccess: (moduleKey) => {
        if (isSuperAdmin) return true;
        return permissions.includes(moduleKey);
      },
      signOut: handleSignOut,
      refresh,
      hydrateAuth,
    };
  }, [authData, betterSession, loading, handleSignOut, refresh, hydrateAuth]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
