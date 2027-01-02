import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface PageHeroBannerProps {
  icon: ReactNode;
  title: ReactNode;
  badge?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
}

/**
 * Shared Invoice-page hero banner header matching the visual design language
 * (top-left & top-right ambient gradient glows, tinted shadow, gradient icon emblem).
 */
export function PageHeroBanner({
  icon,
  title,
  badge,
  description,
  actions,
  className,
}: PageHeroBannerProps) {
  return (
    <div
      className={cn(
        "cnit-hero-banner relative overflow-hidden rounded-2xl border border-white/15 p-4 sm:p-5",
        className
      )}
    >
      {/* Subtle frosted radial highlight orbs */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-16 -top-16 h-44 w-44 rounded-full bg-white/15 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-12 -top-14 h-48 w-48 rounded-full bg-fuchsia-400/25 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/3 -bottom-20 h-36 w-52 rounded-full bg-sky-400/20 blur-3xl"
      />

      <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5 min-w-0">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/16 border border-white/25 text-white backdrop-blur-md shadow-inner">
            {icon}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight leading-tight text-white">
                {title}
              </h1>
              {badge}
            </div>
            {description && (
              <div className="text-sm text-white/85 mt-0.5">{description}</div>
            )}
          </div>
        </div>

        {actions && (
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">{actions}</div>
        )}
      </div>
    </div>
  );
}
