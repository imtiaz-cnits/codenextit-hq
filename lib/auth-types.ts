export type AppRole = string;

export interface AuthMeUser {
  id: string;
  name: string;
  email: string;
  image: string | null;
  designation: string | null;
  isActive: boolean;
  clientId: string | null;
}

export interface AuthMeResponse {
  user: AuthMeUser;
  roles: AppRole[];
  permissions: string[];
  isStaff: boolean;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  isClient: boolean;
  clientId: string | null;
}

export interface AuthProfile {
  id: string;
  full_name: string;
  email: string;
  designation: string | null;
  avatar_url: string | null;
  client_id: string | null;
}

/**
 * Backward-compatible user shape exported by `useAuth()`.
 * Includes `user_metadata.full_name` so unmigrated Phase 3 pages compile cleanly.
 */
export interface AuthUser {
  id: string;
  email: string;
  name: string;
  image: string | null;
  designation: string | null;
  isActive: boolean;
  clientId: string | null;
  user_metadata: {
    full_name: string;
    avatar_url: string | null;
  };
}

export interface AuthSession {
  id: string;
  userId: string;
  expiresAt?: string | Date;
}

export function toAuthProfile(user: AuthMeUser): AuthProfile {
  return {
    id: user.id,
    full_name: user.name || user.email.split("@")[0] || "User",
    email: user.email,
    designation: user.designation,
    avatar_url: user.image,
    client_id: user.clientId,
  };
}

export function toAuthUser(user: AuthMeUser): AuthUser {
  const displayName = user.name || user.email.split("@")[0] || "User";
  return {
    id: user.id,
    email: user.email,
    name: displayName,
    image: user.image,
    designation: user.designation,
    isActive: user.isActive,
    clientId: user.clientId,
    user_metadata: {
      full_name: displayName,
      avatar_url: user.image,
    },
  };
}
