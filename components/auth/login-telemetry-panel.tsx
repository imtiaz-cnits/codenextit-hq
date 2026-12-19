"use client";

import { useState } from "react";
import { Clock, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  splitBrandTitle,
  type ClockSnapshot,
  type LoginInspirationData,
  type LoginWorkspaceInfo,
} from "./login-types";

interface LoginTelemetryPanelProps {
  workspace: LoginWorkspaceInfo;
  inspiration: LoginInspirationData;
  snapshot: ClockSnapshot;
  isDark: boolean;
}

function getShiftPillStyle(state: ClockSnapshot["shiftState"], isDark: boolean): string {
  if (isDark) {
    switch (state) {
      case "OFFICE OPEN":
        return "bg-emerald-500/15 border-emerald-400/35 text-emerald-300";
      case "STARTS SOON":
        return "bg-amber-500/15 border-amber-400/35 text-amber-200";
      case "WEEKEND":
        return "bg-indigo-500/15 border-indigo-400/35 text-indigo-200";
      case "AFTER HOURS":
      default:
        return "bg-slate-950/55 border-violet-400/35 text-violet-200";
    }
  }
  switch (state) {
    case "OFFICE OPEN":
      return "bg-emerald-500/12 border-emerald-500/30 text-emerald-700";
    case "STARTS SOON":
      return "bg-amber-500/12 border-amber-500/30 text-amber-700";
    case "WEEKEND":
      return "bg-indigo-500/12 border-indigo-500/30 text-indigo-700";
    case "AFTER HOURS":
    default:
      return "bg-violet-600/10 border-violet-600/25 text-violet-700";
  }
}

function getShiftDotColor(state: ClockSnapshot["shiftState"], isDark: boolean): string {
  switch (state) {
    case "OFFICE OPEN":
      return isDark ? "bg-emerald-400" : "bg-emerald-500";
    case "STARTS SOON":
      return isDark ? "bg-amber-400" : "bg-amber-500";
    case "WEEKEND":
      return isDark ? "bg-indigo-400" : "bg-indigo-500";
    case "AFTER HOURS":
    default:
      return isDark ? "bg-violet-400" : "bg-violet-600";
  }
}

export function LoginTelemetryPanel({
  workspace,
  inspiration,
  snapshot,
  isDark,
}: LoginTelemetryPanelProps) {
  const [logoFailed, setLogoFailed] = useState(false);
  const [activeInspKind, setActiveInspKind] = useState<"hadith" | "verse">(
    inspiration.hadith ? "hadith" : "verse"
  );

  const brand = splitBrandTitle(workspace.companyName);
  const activeInspiration =
    activeInspKind === "hadith"
      ? inspiration.hadith ?? inspiration.verse
      : inspiration.verse ?? inspiration.hadith;
  const hasBothInspirations = Boolean(inspiration.hadith && inspiration.verse);

  return (
    <div className="space-y-6 lg:space-y-7">
      {/* Single Live Status Pill */}
      <div className="flex flex-wrap items-center gap-2.5">
        <span
          className={cn(
            "inline-flex items-center gap-2 rounded-full border px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] backdrop-blur-md",
            getShiftPillStyle(snapshot.shiftState, isDark)
          )}
        >
          <span className="relative flex h-2 w-2">
            <span
              className={cn(
                "absolute inline-flex h-full w-full rounded-full opacity-75 animate-ping",
                getShiftDotColor(snapshot.shiftState, isDark)
              )}
            />
            <span
              className={cn(
                "relative inline-flex h-2 w-2 rounded-full",
                getShiftDotColor(snapshot.shiftState, isDark)
              )}
            />
          </span>
          {snapshot.shiftState}
        </span>
      </div>

      {/* Hero Brand Lockup */}
      <div className="space-y-3">
        <p
          className={cn(
            "text-[11px] font-semibold uppercase tracking-[0.22em]",
            isDark ? "text-violet-300/90" : "text-violet-700"
          )}
        >
          {snapshot.greeting} · PABNA, BD
        </p>

        <div className="flex items-center gap-4">
          {/* HQ Signature Purple-Violet Brand Icon Box */}
          <div className="login-emblem-gradient relative h-14 w-14 rounded-2xl border border-violet-300/30 text-white shadow-[0_8px_28px_-4px_rgba(139,92,246,0.65)] flex items-center justify-center overflow-hidden shrink-0">
            {workspace.logoUrl && !logoFailed ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={workspace.logoUrl}
                alt={workspace.companyName}
                onError={() => setLogoFailed(true)}
                className="h-9 w-9 object-contain"
              />
            ) : (
              <Sparkles className="h-7 w-7 text-white" />
            )}
          </div>
          <h1
            className={cn(
              "text-4xl sm:text-5xl font-bold tracking-tight leading-[1.06]",
              isDark ? "text-white drop-shadow-sm" : "text-slate-900"
            )}
          >
            {brand.lead}{" "}
            <span
              className={
                isDark
                  ? "login-hq-text-dark drop-shadow-[0_0_24px_rgba(167,139,250,0.45)]"
                  : "login-hq-text-light"
              }
            >
              {brand.accent}
            </span>
          </h1>
        </div>

        <p
          className={cn(
            "text-sm sm:text-base max-w-xl leading-relaxed",
            isDark ? "text-slate-200/90" : "text-slate-700"
          )}
        >
          {workspace.tagline ||
            "Unified command center for engineering, HR, billing, vault & client operations."}
        </p>
      </div>

      {/* Single Spacious Pabna HQ (BST) Live Clock & Shift Pulse Card */}
      <div
        className={cn(
          "rounded-2xl border backdrop-blur-xl overflow-hidden transition-colors duration-300",
          isDark
            ? "border-white/[0.12] bg-slate-950/55 shadow-[0_20px_60px_-20px_rgba(0,0,0,0.65)]"
            : "border-white/80 bg-white/75 shadow-[0_20px_60px_-15px_rgba(15,23,42,0.14)]"
        )}
      >
        <div className="p-5 sm:p-6 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span
              className={cn(
                "text-[11px] font-semibold uppercase tracking-[0.18em] inline-flex items-center gap-1.5",
                isDark ? "text-violet-300" : "text-violet-700"
              )}
            >
              <Clock className="h-3.5 w-3.5" />
              PABNA, BD · HQ
            </span>
            <span
              className={cn(
                "rounded-md border px-2 py-0.5 text-[10px] font-mono font-semibold",
                isDark
                  ? "bg-violet-500/15 border-violet-400/30 text-violet-200"
                  : "bg-violet-600/10 border-violet-600/25 text-violet-700"
              )}
            >
              BST · UTC+6
            </span>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1.5">
            <div
              className="flex items-baseline gap-2 font-mono tabular-nums"
              suppressHydrationWarning
            >
              <span
                className={cn(
                  "text-4xl sm:text-5xl font-bold tracking-tight",
                  isDark ? "text-white" : "text-slate-900"
                )}
              >
                {snapshot.hms}
              </span>
              <span
                className={cn(
                  "text-sm sm:text-base font-semibold",
                  isDark ? "text-slate-400" : "text-slate-500"
                )}
              >
                {snapshot.ampm}
              </span>
            </div>
            <p
              className={cn(
                "text-xs sm:text-sm font-medium",
                isDark ? "text-slate-300" : "text-slate-600"
              )}
              suppressHydrationWarning
            >
              {snapshot.dateFull}
            </p>
          </div>
        </div>

        {/* Bottom Shift Pulse Divider */}
        <div
          className={cn(
            "border-t px-5 sm:px-6 py-3.5 space-y-2",
            isDark
              ? "border-white/10 bg-white/[0.03]"
              : "border-slate-200/80 bg-slate-50/70"
          )}
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 text-xs">
            <span
              className={cn("font-medium", isDark ? "text-slate-200" : "text-slate-700")}
            >
              Office Shift:{" "}
              <span
                className={cn(
                  "font-mono font-semibold",
                  isDark ? "text-violet-300" : "text-violet-700"
                )}
              >
                {snapshot.shiftRangeLabel}
              </span>
            </span>
            <span
              className={cn(
                "text-[11px]",
                isDark ? "text-slate-300/85" : "text-slate-500"
              )}
              suppressHydrationWarning
            >
              {snapshot.shiftSubnote}
            </span>
          </div>
          {snapshot.shiftState === "OFFICE OPEN" && (
            <div
              className={cn(
                "h-1.5 w-full rounded-full overflow-hidden",
                isDark ? "bg-white/10" : "bg-slate-200/80"
              )}
            >
              <div
                className="login-shift-progress-gradient h-full rounded-full transition-all duration-700"
                style={{ width: `${snapshot.shiftProgressPct}%` }}
              />
            </div>
          )}
        </div>
      </div>

      {/* Daily Inspiration Micro-Strip */}
      {activeInspiration && (
        <div
          className={cn(
            "rounded-2xl border backdrop-blur-xl px-5 py-4 space-y-2 transition-colors duration-300",
            isDark
              ? "border-white/[0.12] bg-slate-950/55"
              : "border-white/80 bg-white/75 shadow-[0_12px_36px_-18px_rgba(15,23,42,0.14)]"
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className={cn(
                "inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.18em]",
                isDark ? "text-amber-300" : "text-amber-600"
              )}
            >
              <Sparkles className="h-3 w-3" />
              {activeInspiration.kind === "hadith"
                ? "Daily Reflection · Hadith"
                : "Daily Reflection · Ayat"}
            </span>
            <div className="flex items-center gap-2">
              <span
                className={cn(
                  "text-[10px] font-medium",
                  isDark ? "text-slate-300/80" : "text-slate-500"
                )}
              >
                {activeInspiration.citation}
              </span>
              {hasBothInspirations && (
                <button
                  type="button"
                  onClick={() =>
                    setActiveInspKind((prev) => (prev === "hadith" ? "verse" : "hadith"))
                  }
                  className={cn(
                    "rounded-full border px-2 py-0.5 text-[10px] font-medium transition-colors cursor-pointer",
                    isDark
                      ? "bg-violet-500/15 border-violet-400/25 text-violet-200 hover:bg-violet-500/25"
                      : "bg-violet-600/10 border-violet-600/25 text-violet-700 hover:bg-violet-600/15"
                  )}
                >
                  {activeInspKind === "hadith" ? "Ayat" : "Hadith"}
                </button>
              )}
            </div>
          </div>
          <p
            className={cn(
              "font-bengali text-[13px] leading-relaxed line-clamp-2",
              isDark ? "text-slate-100/90" : "text-slate-700"
            )}
          >
            {activeInspiration.text}
          </p>
        </div>
      )}
    </div>
  );
}
