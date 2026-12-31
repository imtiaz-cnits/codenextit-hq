"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

const A4_PX_WIDTH = 794;
const A4_PX_HEIGHT = 1119;

interface ScaledA4PreviewProps {
  children: ReactNode;
  className?: string;
}

/**
 * Renders full-resolution A4 paper components (794px wide, single or multi-page)
 * cleanly auto-scaled inside Quick View modals with read-only interaction protection.
 */
export function ScaledA4Preview({ children, className }: ScaledA4PreviewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const innerRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(0.68);
  const [contentH, setContentH] = useState(A4_PX_HEIGHT);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateScale = () => {
      const w = el.clientWidth;
      if (w <= 0) return;
      const next = Math.min(0.92, Math.max(0.32, (w - 16) / A4_PX_WIDTH));
      setScale(Math.round(next * 1000) / 1000);
    };

    updateScale();
    const ro = new ResizeObserver(updateScale);
    ro.observe(el);
    window.addEventListener("resize", updateScale);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", updateScale);
    };
  }, []);

  useEffect(() => {
    const el = innerRef.current;
    if (!el) return;
    const syncH = () => {
      const h = el.scrollHeight;
      if (h > 0) setContentH(Math.max(A4_PX_HEIGHT, h));
    };
    syncH();
    const ro = new ResizeObserver(syncH);
    ro.observe(el);
    return () => ro.disconnect();
  }, [children]);

  return (
    <div
      ref={containerRef}
      className={cn(
        "flex w-full justify-center rounded-xl border border-border/50 bg-muted/40 dark:bg-muted/20 p-2 sm:p-3 overflow-hidden",
        className
      )}
    >
      <div
        className="relative shrink-0 overflow-hidden rounded-md shadow-md ring-1 ring-black/5"
        style={{
          width: `${Math.round(A4_PX_WIDTH * scale)}px`,
          height: `${Math.round(contentH * scale)}px`,
        }}
      >
        <div
          ref={innerRef}
          aria-hidden="true"
          className="origin-top-left pointer-events-none select-none"
          style={{
            width: `${A4_PX_WIDTH}px`,
            transform: `scale(${scale})`,
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
