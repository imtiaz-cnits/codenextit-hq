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
        "relative overflow-hidden rounded-2xl border border-primary/20 bg-gradient-to-br from-primary/[0.06] via-card/85 to-primary-glow/[0.05] backdrop-blur-sm p-4 sm:p-5 shadow-[0_8px_28px_-14px_color-mix(in_oklab,var(--primary)_24%,transparent)] dark:shadow-[0_10px_30px_-14px_color-mix(in_oklab,var(--primary)_32%,transparent)]",
        className
      )}
    >
      {/* Top-left ambient violet gradient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-12 -top-12 h-36 w-36 rounded-full bg-primary/15 blur-3xl"
      />
      {/* Top-right ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-primary/12 blur-3xl"
      />
      {/* Soft bottom accent glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/3 -bottom-16 h-32 w-44 rounded-full bg-primary-glow/12 blur-3xl"
      />

      <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5 min-w-0">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl gradient-primary text-primary-foreground shadow-elegant">
            {icon}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight leading-tight">
                {title}
              </h1>
              {badge}
            </div>
            {description && (
              <div className="text-sm text-muted-foreground mt-0.5">{description}</div>
            )}
          </div>
        </div>

        {actions && (
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>
        )}
      </div>
    </div>
  );
}
