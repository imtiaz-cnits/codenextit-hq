"use client";

import { Lock, Sparkles } from "lucide-react";
import { LoginForm } from "@/app/login/login-form";
import { cn } from "@/lib/utils";
import { splitBrandTitle, type LoginWorkspaceInfo } from "./login-types";

interface LoginVaultCardProps {
  googleEnabled: boolean;
  motionPaused: boolean;
  workspace: LoginWorkspaceInfo;
  isDark: boolean;
}

export function LoginVaultCard({
  googleEnabled,
  motionPaused,
  workspace,
  isDark,
}: LoginVaultCardProps) {
  const brand = splitBrandTitle(workspace.companyName);

  const bracketTone = isDark
    ? "border-violet-400/40 group-hover/vault:border-violet-300/90 group-focus-within/vault:border-violet-300/90 group-hover/vault:drop-shadow-[0_0_8px_rgba(167,139,250,0.65)] group-focus-within/vault:drop-shadow-[0_0_8px_rgba(167,139,250,0.65)]"
    : "border-violet-600/30 group-hover/vault:border-violet-600/75 group-focus-within/vault:border-violet-600/75 group-hover/vault:drop-shadow-[0_0_6px_rgba(124,58,237,0.35)] group-focus-within/vault:drop-shadow-[0_0_6px_rgba(124,58,237,0.35)]";

  return (
    <div className="relative mx-auto w-full max-w-[440px]">
      {/* Compact Brand Header for Mobile (< lg) */}
      <div className="mb-5 flex lg:hidden items-center justify-center gap-2.5">
        <div className="login-emblem-gradient flex h-9 w-9 items-center justify-center rounded-xl border border-violet-300/30 text-white shadow-[0_8px_24px_-4px_rgba(139,92,246,0.6)]">
          <Sparkles className="h-4.5 w-4.5 text-white" />
        </div>
        <span
          className={cn(
            "text-xl font-bold tracking-tight",
            isDark ? "text-white" : "text-slate-900"
          )}
        >
          {brand.lead}{" "}
          <span className={isDark ? "login-hq-text-dark" : "login-hq-text-light"}>
            {brand.accent}
          </span>
        </span>
      </div>

      {/* Vault Frame Wrapper (Precision Border Beam + Focus-Reactive HUD Brackets) */}
      <div className="group/vault relative">
        {/* Layer C — Dual-Corner Asymmetric Violet / Indigo Prism Backglow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10"
        >
          <div
            className={cn(
              "absolute -bottom-8 -left-8 h-48 w-48 rounded-full bg-[#7c3aed] blur-3xl transition-opacity duration-500",
              isDark ? "opacity-22 group-hover/vault:opacity-32" : "opacity-12 group-hover/vault:opacity-18"
            )}
          />
          <div
            className={cn(
              "absolute -top-8 -right-8 h-48 w-48 rounded-full bg-[#4f46e5] blur-3xl transition-opacity duration-500",
              isDark ? "opacity-22 group-hover/vault:opacity-32" : "opacity-10 group-hover/vault:opacity-16"
            )}
          />
        </div>

        {/* Layer B — Focus-Reactive Architectural HUD Corner Brackets */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-3 transition-all duration-500 ease-out group-hover/vault:-inset-2.5 group-focus-within/vault:-inset-2.5"
        >
          <span
            className={cn(
              "absolute top-0 left-0 h-5 w-5 rounded-tl-xl border-t-[1.5px] border-l-[1.5px] transition-all duration-500",
              bracketTone
            )}
          />
          <span
            className={cn(
              "absolute top-0 right-0 h-5 w-5 rounded-tr-xl border-t-[1.5px] border-r-[1.5px] transition-all duration-500",
              bracketTone
            )}
          />
          <span
            className={cn(
              "absolute bottom-0 left-0 h-5 w-5 rounded-bl-xl border-b-[1.5px] border-l-[1.5px] transition-all duration-500",
              bracketTone
            )}
          />
          <span
            className={cn(
              "absolute bottom-0 right-0 h-5 w-5 rounded-br-xl border-b-[1.5px] border-r-[1.5px] transition-all duration-500",
              bracketTone
            )}
          />
        </div>

        {/* Sign-In Frosted Glass Vault Card — Explicit isDark Surface */}
        <div
          className={cn(
            "relative overflow-hidden rounded-3xl border backdrop-blur-2xl transition-colors duration-300",
            isDark
              ? "bg-slate-950/60 border-white/15 shadow-[0_24px_80px_-12px_rgba(0,0,0,0.75)] hover:border-violet-400/35"
              : "bg-white/[0.78] border-white/80 shadow-[0_24px_70px_-15px_rgba(15,23,42,0.18)] hover:border-violet-500/40"
          )}
        >
          {/* Top Specular Highlight Edge */}
          <div
            aria-hidden="true"
            className="relative z-10 h-px w-full bg-gradient-to-r from-transparent via-violet-400/60 to-transparent"
          />

          <div className="relative z-10 p-6 sm:p-8 space-y-6">
            <div className="space-y-1.5">
              <div
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.16em]",
                  isDark
                    ? "bg-violet-500/15 border-violet-400/30 text-violet-200"
                    : "bg-violet-600/10 border-violet-600/25 text-violet-700"
                )}
              >
                <Lock className="h-3 w-3" />
                Authorized Portal
              </div>
              <h2
                className={cn(
                  "text-2xl font-bold tracking-tight pt-1",
                  isDark ? "text-white" : "text-slate-900"
                )}
              >
                Sign in to Workspace
              </h2>
              <p
                className={cn(
                  "text-sm",
                  isDark ? "text-slate-300" : "text-slate-600"
                )}
              >
                Enter your CodeNext staff or client credentials to continue.
              </p>
            </div>

            <LoginForm googleEnabled={googleEnabled} isDark={isDark} />
          </div>
        </div>

        {/* Layer A — Traveling 1px Perimeter Light Beam (strictly masked to border) */}
        <div
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-0 rounded-3xl p-[1px] overflow-hidden login-beam-mask transition-opacity duration-500",
            isDark ? "opacity-95" : "opacity-75"
          )}
        >
          <div
            className={cn(
              "absolute -inset-[85%] login-beam-spin",
              motionPaused && "login-paused"
            )}
            style={{
              background:
                "conic-gradient(from 0deg, transparent 0deg 250deg, #7c3aed 290deg, #a78bfa 325deg, #6366f1 345deg, transparent 360deg)",
            }}
          />
        </div>
      </div>
    </div>
  );
}
