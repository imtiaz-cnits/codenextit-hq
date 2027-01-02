"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Moon, Pause, Play, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTheme } from "@/lib/theme-context";
import { cn } from "@/lib/utils";
import { LoginTelemetryPanel } from "./login-telemetry-panel";
import {
  computeClockSnapshot,
  type AmbienceMood,
  type LoginInspirationData,
  type LoginWorkspaceInfo,
} from "./login-types";
import { LoginVaultCard } from "./login-vault-card";

const LOGIN_ANIMATION_CSS = `
@keyframes login-aurora-drift-a {
  0%, 100% { transform: translate3d(0, 0, 0) scale(1); }
  50% { transform: translate3d(6%, -4%, 0) scale(1.08); }
}
@keyframes login-aurora-drift-b {
  0%, 100% { transform: translate3d(0, 0, 0) scale(1.02); }
  50% { transform: translate3d(-5%, 5%, 0) scale(0.95); }
}
@keyframes login-beam-spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}
.login-aurora-a { animation: login-aurora-drift-a 18s ease-in-out infinite; }
.login-aurora-b { animation: login-aurora-drift-b 24s ease-in-out infinite; }
.login-beam-spin { animation: login-beam-spin 8s linear infinite; }
.login-paused { animation-play-state: paused !important; }
.login-beam-mask {
  -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
  -webkit-mask-composite: xor;
  mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
  mask-composite: exclude;
}
@media (prefers-reduced-motion: reduce) {
  .login-aurora-a,
  .login-aurora-b,
  .login-beam-spin {
    animation: none !important;
  }
}
`;

const DARK_ORBS: Record<AmbienceMood, { orbA: string; orbB: string; orbC: string }> = {
  dawn: {
    orbA: "from-[#6d28d9]/36 via-[#9333ea]/24 to-[#4f46e5]/22",
    orbB: "from-[#4f46e5]/30 via-[#7c3aed]/20 to-[#6d28d9]/16",
    orbC: "from-[#9333ea]/20 via-[#4f46e5]/14 to-transparent",
  },
  workday: {
    orbA: "from-[#6d28d9]/38 via-[#7c3aed]/28 to-[#9333ea]/20",
    orbB: "from-[#9333ea]/28 via-[#4f46e5]/22 to-[#6d28d9]/15",
    orbC: "from-[#4f46e5]/22 via-[#7c3aed]/14 to-transparent",
  },
  midnight: {
    orbA: "from-[#5b21b6]/38 via-[#6d28d9]/28 to-[#4f46e5]/22",
    orbB: "from-[#4f46e5]/26 via-[#9333ea]/20 to-slate-900/12",
    orbC: "from-[#6d28d9]/22 via-[#4f46e5]/15 to-transparent",
  },
};

const LIGHT_ORBS: Record<AmbienceMood, { orbA: string; orbB: string; orbC: string }> = {
  dawn: {
    orbA: "from-violet-400/24 via-purple-300/20 to-indigo-200/18",
    orbB: "from-indigo-300/22 via-violet-300/18 to-purple-200/12",
    orbC: "from-purple-300/16 via-indigo-200/10 to-transparent",
  },
  workday: {
    orbA: "from-violet-400/24 via-purple-300/18 to-indigo-300/16",
    orbB: "from-indigo-300/22 via-violet-300/16 to-purple-200/12",
    orbC: "from-indigo-300/15 via-violet-200/10 to-transparent",
  },
  midnight: {
    orbA: "from-violet-400/20 via-indigo-300/18 to-purple-200/14",
    orbB: "from-indigo-300/18 via-purple-300/15 to-slate-200/10",
    orbC: "from-indigo-300/14 via-violet-200/10 to-transparent",
  },
};

interface LoginCommandDeckProps {
  workspace: LoginWorkspaceInfo;
  inspiration: LoginInspirationData;
  googleEnabled: boolean;
  hasVideoBackdrop: boolean;
  initialNowIso: string;
}

export function LoginCommandDeck({
  workspace,
  inspiration,
  googleEnabled,
  hasVideoBackdrop,
  initialNowIso,
}: LoginCommandDeckProps) {
  const { theme, toggle } = useTheme();
  const [mounted, setMounted] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.parse(initialNowIso));
  const [motionPaused, setMotionPaused] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);

  const spotlightRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    setMounted(true);
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      setMotionPaused(true);
    }
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (motionPaused) {
      video.pause();
    } else {
      void video.play().catch(() => {
        /* autoplay fallback handled gracefully */
      });
    }
  }, [motionPaused, videoReady]);

  // Single explicit source of truth for both telemetry and vault surfaces
  const isDark = mounted ? theme === "dark" : false;
  const showVideo = hasVideoBackdrop && !videoFailed;

  const snapshot = useMemo(
    () => computeClockSnapshot(new Date(nowMs), workspace),
    [nowMs, workspace]
  );

  const orbTheme = isDark ? DARK_ORBS[snapshot.mood] : LIGHT_ORBS[snapshot.mood];

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const node = spotlightRef.current;
    if (!node) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const color = isDark ? "rgba(139, 92, 246, 0.13)" : "rgba(124, 58, 237, 0.08)";
    node.style.background = `radial-gradient(620px circle at ${x}px ${y}px, ${color}, transparent 60%)`;
  };

  return (
    <div
      data-login-theme={isDark ? "dark" : "light"}
      onPointerMove={handlePointerMove}
      className={cn(
        "relative min-h-screen w-full overflow-x-clip flex flex-col justify-between transition-colors duration-300",
        isDark
          ? "bg-[#050a18] text-slate-100"
          : "bg-gradient-to-br from-slate-50 via-violet-50/60 to-indigo-50/60 text-slate-900"
      )}
    >
      <style>{LOGIN_ANIMATION_CSS}</style>

      {/* Scenic Himalayan Sunset-to-Dusk Video Backdrop (public/videos/login-bg.mp4) */}
      {showVideo && (
        <>
          <video
            ref={videoRef}
            src="/videos/login-bg.mp4"
            autoPlay
            muted
            loop
            playsInline
            preload="auto"
            onCanPlay={() => setVideoReady(true)}
            onLoadedData={() => setVideoReady(true)}
            onError={() => setVideoFailed(true)}
            aria-hidden="true"
            className={cn(
              "pointer-events-none fixed inset-0 h-full w-full object-cover object-center transition-opacity duration-700",
              videoReady ? "opacity-100" : "opacity-0"
            )}
          />
          {videoReady &&
            (isDark ? (
              <div aria-hidden="true" className="pointer-events-none fixed inset-0">
                <div className="absolute inset-0 bg-slate-950/55" />
                <div className="absolute inset-0 bg-gradient-to-r from-slate-950/75 via-slate-950/35 to-slate-950/70" />
                <div className="absolute inset-0 bg-gradient-to-b from-slate-950/70 via-transparent to-slate-950/75" />
              </div>
            ) : (
              <div
                aria-hidden="true"
                className="pointer-events-none fixed inset-0 bg-gradient-to-br from-slate-50/65 via-violet-50/35 to-white/60"
              />
            ))}
        </>
      )}

      {/* Time-Adaptive Layered Aurora Mesh (HQ Signature Violet / Purple / Indigo) */}
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none fixed inset-0 overflow-hidden transition-opacity duration-700",
          showVideo && videoReady ? "opacity-35" : "opacity-100"
        )}
      >
        <div
          className={cn(
            "absolute -top-44 -left-32 h-[580px] w-[580px] rounded-full bg-gradient-to-br blur-[120px] transition-colors duration-1000 login-aurora-a",
            orbTheme.orbA,
            motionPaused && "login-paused"
          )}
        />
        <div
          className={cn(
            "absolute -bottom-48 -right-28 h-[620px] w-[620px] rounded-full bg-gradient-to-tr blur-[130px] transition-colors duration-1000 login-aurora-b",
            orbTheme.orbB,
            motionPaused && "login-paused"
          )}
        />
        <div
          className={cn(
            "absolute top-1/3 left-1/2 -translate-x-1/2 h-[460px] w-[680px] rounded-full bg-gradient-to-b blur-[140px]",
            orbTheme.orbC
          )}
        />

        {/* Subtle Architectural Micro-Grid */}
        <div
          className={cn(
            "absolute inset-0",
            isDark ? "opacity-[0.16]" : "opacity-[0.22]"
          )}
          style={{
            backgroundImage:
              "radial-gradient(rgba(100,116,139,0.45) 1px, transparent 1px)",
            backgroundSize: "28px 28px",
          }}
        />

        {/* Theme-Aware Radial Vignette */}
        <div
          className={cn(
            "absolute inset-0",
            isDark
              ? "bg-[radial-gradient(ellipse_at_center,transparent_25%,rgba(5,10,24,0.82)_100%)]"
              : "bg-[radial-gradient(ellipse_at_center,transparent_30%,rgba(241,245,249,0.72)_100%)]"
          )}
        />
      </div>

      {/* Desktop Cursor Radial Spotlight */}
      <div
        ref={spotlightRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 hidden lg:block transition-opacity duration-300"
      />

      {/* Minimalist Top HUD Bar */}
      <header className="relative z-20 flex flex-wrap items-center justify-between gap-3 px-4 sm:px-8 pt-4 sm:pt-5">
        <div
          className={cn(
            "inline-flex items-center gap-2.5 rounded-full border px-3.5 py-1.5 backdrop-blur-xl text-[11px] font-mono transition-colors duration-300",
            isDark
              ? "border-white/15 bg-slate-950/55 text-slate-200"
              : "border-slate-200/80 bg-white/75 text-slate-700 shadow-sm"
          )}
        >
          <span
            className={cn(
              "h-2 w-2 rounded-full bg-violet-400",
              isDark
                ? "shadow-[0_0_10px_rgba(167,139,250,0.9)]"
                : "shadow-[0_0_8px_rgba(124,58,237,0.45)]"
            )}
          />
          <span suppressHydrationWarning>{snapshot.hudDateTime}</span>
          <span
            className={cn(
              "hidden sm:inline",
              isDark ? "text-white/25" : "text-slate-300"
            )}
          >
            |
          </span>
          <span
            className={cn(
              "hidden sm:inline font-semibold tracking-wider",
              isDark ? "text-violet-300" : "text-violet-700"
            )}
          >
            PABNA HQ
          </span>
        </div>

        {/* Ultra-minimal Top-Right Controls: Theme Toggle + Motion Pause/Play */}
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={toggle}
            aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
            title={isDark ? "Switch to light mode" : "Switch to dark mode"}
            className={cn(
              "h-8 w-8 rounded-full border backdrop-blur-xl cursor-pointer transition-colors",
              isDark
                ? "border-white/15 bg-slate-950/55 text-slate-200 hover:bg-slate-900/75 hover:text-white"
                : "border-slate-200/80 bg-white/75 text-slate-700 hover:bg-white hover:text-slate-900 shadow-sm"
            )}
          >
            {mounted ? (
              isDark ? (
                <Sun className="h-3.5 w-3.5" />
              ) : (
                <Moon className="h-3.5 w-3.5" />
              )
            ) : (
              <span className="h-3.5 w-3.5" />
            )}
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setMotionPaused((prev) => !prev)}
            aria-label={motionPaused ? "Play ambient motion" : "Pause ambient motion"}
            title={motionPaused ? "Play ambient motion" : "Pause ambient motion"}
            className={cn(
              "h-8 w-8 rounded-full border backdrop-blur-xl cursor-pointer transition-colors",
              isDark
                ? "border-white/15 bg-slate-950/55 text-slate-200 hover:bg-slate-900/75 hover:text-white"
                : "border-slate-200/80 bg-white/75 text-slate-700 hover:bg-white hover:text-slate-900 shadow-sm"
            )}
          >
            {motionPaused ? (
              <Play className="h-3.5 w-3.5" />
            ) : (
              <Pause className="h-3.5 w-3.5" />
            )}
          </Button>
        </div>
      </header>

      {/* Main 2-Column Floating Glass Stage */}
      <main className="relative z-10 mx-auto w-full max-w-6xl px-4 sm:px-8 py-8 lg:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-center gap-10 lg:gap-12">
          {/* Left Column: Live Agency Telemetry (stacks below vault on mobile) */}
          <div className="order-2 lg:order-1 lg:col-span-7">
            <LoginTelemetryPanel
              workspace={workspace}
              inspiration={inspiration}
              snapshot={snapshot}
              isDark={isDark}
            />
          </div>

          {/* Right Column: Border Beam Frosted Glass Vault Card (first on mobile) */}
          <div className="order-1 lg:order-2 lg:col-span-5">
            <LoginVaultCard
              googleEnabled={googleEnabled}
              motionPaused={motionPaused}
              workspace={workspace}
              isDark={isDark}
            />
          </div>
        </div>
      </main>

      {/* Minimalist Bottom Telemetry Footer */}
      <footer
        className={cn(
          "relative z-20 flex flex-col sm:flex-row items-center justify-between gap-2 px-4 sm:px-8 pb-4 sm:pb-5 text-[11px]",
          isDark ? "text-slate-300/85" : "text-slate-600"
        )}
      >
        <p suppressHydrationWarning>
          © {snapshot.year} {workspace.companyName} · Agency Operating System
        </p>
        <div
          className={cn(
            "inline-flex items-center gap-2 rounded-full border px-3 py-1 backdrop-blur-md",
            isDark
              ? "border-emerald-400/25 bg-slate-950/55 text-emerald-300"
              : "border-emerald-500/25 bg-white/70 text-emerald-700"
          )}
        >
          <span
            className={cn(
              "h-1.5 w-1.5 rounded-full",
              isDark
                ? "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]"
                : "bg-emerald-500"
            )}
          />
          <span className="font-medium">All Systems Operational</span>
        </div>
      </footer>
    </div>
  );
}
