"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowRight, Eye, EyeOff, Loader2, Lock, Mail } from "lucide-react";
import { toast } from "sonner";
import { signIn } from "../../lib/auth-client";
import { useAuth } from "../../lib/auth-context";
import { cn } from "../../lib/utils";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";

interface LoginFormProps {
  googleEnabled: boolean;
  isDark?: boolean;
}

export function LoginForm({ googleEnabled, isDark = false }: LoginFormProps) {
  const { isAuthenticated, isStaff, isClient, loading, signOut, refresh } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [unauthorizedNotice, setUnauthorizedNotice] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("reason") === "unauthorized") {
        setUnauthorizedNotice(true);
      }
    }
  }, []);

  useEffect(() => {
    if (!loading && isAuthenticated) {
      if (isStaff || isClient) {
        router.push("/");
      } else {
        setUnauthorizedNotice(true);
      }
    }
  }, [loading, isAuthenticated, isStaff, isClient, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const { data, error } = await signIn.email({
        email: email.trim(),
        password,
      });

      if (error) {
        const msg = error.message || "Invalid email or password.";
        console.error("[login] signIn.email error", error);
        setErrorMsg(msg);
        toast.error(msg);
        return;
      }

      if (!data?.user) {
        const msg = "No session returned. Please try again.";
        setErrorMsg(msg);
        toast.error(msg);
        return;
      }

      await refresh();
      toast.success("Welcome back!");
      router.refresh();
      router.push("/");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Unexpected sign-in error";
      console.error("[login] unexpected error", err);
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    if (!googleEnabled) {
      toast.error("Google sign-in is not configured for this workspace.");
      return;
    }

    setErrorMsg(null);
    setGoogleSubmitting(true);
    try {
      const { error } = await signIn.social({
        provider: "google",
        callbackURL: "/",
      });
      if (error) {
        const msg = error.message || "Google sign-in failed.";
        setErrorMsg(msg);
        toast.error(msg);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Google sign-in failed.";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setGoogleSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {unauthorizedNotice && (
        <div
          className={cn(
            "rounded-xl border px-3.5 py-2.5 text-xs space-y-2 backdrop-blur-md",
            isDark
              ? "border-amber-400/30 bg-amber-500/12 text-amber-100"
              : "border-amber-500/30 bg-amber-500/10 text-amber-900"
          )}
        >
          <p className="leading-relaxed">
            Your account is pending administrator approval and does not have an assigned workspace
            role yet. Please contact an administrator.
          </p>
          {isAuthenticated && !isStaff && !isClient && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className={cn(
                "h-7",
                isDark
                  ? "border-amber-300/30 bg-white/5 text-amber-100 hover:bg-white/10 hover:text-white"
                  : "border-amber-500/35 bg-white/70 text-amber-900 hover:bg-amber-50"
              )}
              onClick={async () => {
                await signOut();
                setUnauthorizedNotice(false);
              }}
            >
              Sign out
            </Button>
          )}
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className={cn(
            "flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs backdrop-blur-md",
            isDark
              ? "border-rose-400/35 bg-rose-500/15 text-rose-200"
              : "border-rose-500/30 bg-rose-500/10 text-rose-700"
          )}
        >
          <AlertCircle
            className={cn(
              "h-4 w-4 shrink-0 mt-0.5",
              isDark ? "text-rose-300" : "text-rose-600"
            )}
          />
          <span className="leading-relaxed">{errorMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <Label
            htmlFor="email"
            className={cn(
              "text-xs font-medium",
              isDark ? "text-slate-200" : "text-slate-700"
            )}
          >
            Email address
          </Label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              id="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@codenextit.com"
              className={cn(
                "login-glass-input h-11 rounded-xl pl-10 placeholder:text-slate-400 transition-colors",
                isDark
                  ? "border-white/15 bg-slate-900/65 text-white focus-visible:border-violet-400/70 focus-visible:ring-violet-500/60"
                  : "border-slate-300/80 bg-white/85 text-slate-900 focus-visible:border-violet-500/70 focus-visible:ring-violet-500/40"
              )}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label
            htmlFor="password"
            className={cn(
              "text-xs font-medium",
              isDark ? "text-slate-200" : "text-slate-700"
            )}
          >
            Password
          </Label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              id="password"
              type={showPassword ? "text" : "password"}
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className={cn(
                "login-glass-input h-11 rounded-xl pl-10 pr-10 placeholder:text-slate-400 transition-colors",
                isDark
                  ? "border-white/15 bg-slate-900/65 text-white focus-visible:border-violet-400/70 focus-visible:ring-violet-500/60"
                  : "border-slate-300/80 bg-white/85 text-slate-900 focus-visible:border-violet-500/70 focus-visible:ring-violet-500/40"
              )}
            />
            <button
              type="button"
              aria-label={showPassword ? "Hide password" : "Show password"}
              onClick={() => setShowPassword((prev) => !prev)}
              className={cn(
                "absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 transition-colors cursor-pointer",
                isDark ? "hover:text-violet-300" : "hover:text-violet-600"
              )}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <Button
          type="submit"
          variant="ghost"
          disabled={submitting || googleSubmitting}
          className="login-cta-gradient bg-violet-600 hover:bg-violet-700 group h-11 w-full rounded-xl text-white hover:text-white font-semibold shadow-[0_10px_34px_-6px_rgba(124,58,237,0.65)] border border-violet-400/25 transition-all duration-200 cursor-pointer"
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
              Signing in...
            </>
          ) : (
            <>
              <span>Sign in to HQ</span>
              <ArrowRight className="ml-2 h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
            </>
          )}
        </Button>
      </form>

      <div className="flex items-center gap-3 pt-1">
        <div className={cn("h-px flex-1", isDark ? "bg-white/15" : "bg-slate-200")} />
        <span
          className={cn(
            "text-[10px] font-semibold uppercase tracking-[0.18em]",
            isDark ? "text-slate-400" : "text-slate-500"
          )}
        >
          or
        </span>
        <div className={cn("h-px flex-1", isDark ? "bg-white/15" : "bg-slate-200")} />
      </div>

      <Button
        type="button"
        variant="outline"
        className={cn(
          "h-10 w-full rounded-xl disabled:opacity-50 cursor-pointer transition-colors",
          isDark
            ? "border-white/15 bg-white/[0.07] text-white hover:bg-white/[0.12] hover:text-white"
            : "border-slate-200 bg-white/90 text-slate-800 hover:bg-white hover:text-slate-900"
        )}
        onClick={handleGoogle}
        disabled={!googleEnabled || submitting || googleSubmitting}
        title={
          !googleEnabled
            ? "Google sign-in is not configured in this environment"
            : undefined
        }
      >
        {googleSubmitting ? (
          <Loader2 className="h-4 w-4 mr-2 animate-spin" />
        ) : (
          <svg className="h-4 w-4 mr-2" viewBox="0 0 24 24">
            <path
              fill="#4285F4"
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            />
            <path
              fill="#34A853"
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            />
            <path
              fill="#FBBC05"
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
            />
            <path
              fill="#EA4335"
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
            />
          </svg>
        )}
        Continue with Google
      </Button>

      <div
        className={cn(
          "pt-1 text-center text-xs",
          isDark ? "text-slate-400" : "text-slate-500"
        )}
      >
        Don&apos;t have an account?{" "}
        <Link
          href="/signup"
          className={cn(
            "font-semibold hover:underline transition-colors",
            isDark
              ? "text-violet-400 hover:text-violet-300"
              : "text-violet-600 hover:text-violet-700"
          )}
        >
          Sign up
        </Link>
      </div>
    </div>
  );
}
