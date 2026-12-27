"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import * as SheetPrimitive from "@radix-ui/react-dialog";
import { cva, type VariantProps } from "class-variance-authority";
import { X } from "lucide-react";

import { cn } from "../../lib/utils";

const Sheet = SheetPrimitive.Root;

const SheetTrigger = SheetPrimitive.Trigger;

const SheetClose = SheetPrimitive.Close;

const SheetPortal = SheetPrimitive.Portal;

const SheetOverlay = React.forwardRef<
  React.ElementRef<typeof SheetPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof SheetPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <SheetPrimitive.Overlay
    className={cn(
      "fixed inset-0 z-50 bg-slate-950/36 backdrop-blur-[3px] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
      className,
    )}
    {...props}
    ref={ref}
  />
));
SheetOverlay.displayName = SheetPrimitive.Overlay.displayName;

const sheetVariants = cva(
  "fixed z-50 gap-4 transition ease-in-out data-[state=closed]:duration-300 data-[state=open]:duration-500 data-[state=open]:animate-in data-[state=closed]:animate-out",
  {
    variants: {
      side: {
        top: "inset-x-0 top-0 border-b border-border bg-card/98 backdrop-blur-xl p-6 shadow-2xl data-[state=closed]:slide-out-to-top data-[state=open]:slide-in-from-top",
        bottom:
          "inset-x-0 bottom-0 border-t border-border bg-card/98 backdrop-blur-xl p-6 shadow-2xl data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom",
        left: "inset-y-0 left-0 h-full w-3/4 border-r border-border bg-card/98 backdrop-blur-xl p-6 shadow-2xl data-[state=closed]:slide-out-to-left data-[state=open]:slide-in-from-left sm:max-w-sm",
        right:
          "cnit-glass-sheet inset-y-[10px] right-[10px] h-[calc(100dvh-20px)] w-[calc(100vw-20px)] sm:max-w-[660px] gap-0 rounded-2xl sm:rounded-3xl border border-slate-200/90 dark:border-white/10 overflow-hidden data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right",
      },
    },
    defaultVariants: {
      side: "right",
    },
  },
);

const AUTO_STEPS = [
  { id: 0, num: "01", label: "Details", ratio: 0 },
  { id: 1, num: "02", label: "Setup", ratio: 0.45 },
  { id: 2, num: "03", label: "Review", ratio: 1 },
] as const;

function measureDrawerProgress(root: HTMLElement): {
  headerEl: HTMLElement | null;
  scrollEl: HTMLElement | null;
  scrollPct: number;
  formPct: number;
  hasForm: boolean;
} {
  const firstDiv = root.querySelector<HTMLElement>(":scope > div");
  const headerEl =
    firstDiv &&
    !firstDiv.classList.contains("overflow-y-auto") &&
    firstDiv.querySelector("h2, [data-slot='sheet-title']")
      ? firstDiv
      : null;

  const scrollEl =
    root.querySelector<HTMLElement>("form > div.overflow-y-auto") ??
    root.querySelector<HTMLElement>("div.overflow-y-auto");

  let scrollPct = 0;
  if (scrollEl) {
    const maxScroll = scrollEl.scrollHeight - scrollEl.clientHeight;
    if (maxScroll > 10) {
      scrollPct = Math.min(100, Math.max(0, Math.round((scrollEl.scrollTop / maxScroll) * 100)));
    }
  }

  const form = root.querySelector<HTMLFormElement>("form");
  if (!form) {
    return { headerEl, scrollEl, scrollPct, formPct: 0, hasForm: false };
  }

  const controls = Array.from(
    form.querySelectorAll<HTMLElement>(
      'input:not([type="hidden"]):not([type="file"]):not([type="checkbox"]):not([type="radio"]):not([type="range"]), textarea, button[role="combobox"]',
    ),
  ).filter((el) => el.offsetParent !== null);

  if (controls.length === 0) {
    return { headerEl, scrollEl, scrollPct, formPct: 0, hasForm: false };
  }

  let filled = 0;
  for (const el of controls) {
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
      const val = el.value.trim();
      if (val.length > 0 && val !== "0") filled += 1;
    } else if (el.getAttribute("role") === "combobox") {
      if (!el.hasAttribute("data-placeholder") && (el.textContent?.trim().length ?? 0) > 0) {
        filled += 1;
      }
    }
  }

  const formPct = Math.min(100, Math.round((filled / controls.length) * 100));
  return { headerEl, scrollEl, scrollPct, formPct, hasForm: true };
}

function SheetDynamicProgressBar({
  contentRef,
}: {
  contentRef: React.RefObject<HTMLDivElement | null>;
}) {
  const [headerTarget, setHeaderTarget] = React.useState<HTMLElement | null>(null);
  const [scrollPct, setScrollPct] = React.useState(0);
  const [formPct, setFormPct] = React.useState(0);
  const [hasForm, setHasForm] = React.useState(false);

  React.useEffect(() => {
    const root = contentRef.current;
    if (!root) return;

    let rafId = 0;
    let currentScrollEl: HTMLElement | null = null;

    const sync = () => {
      const node = contentRef.current;
      if (!node) return;
      const metrics = measureDrawerProgress(node);
      setHeaderTarget((prev) => (prev === metrics.headerEl ? prev : metrics.headerEl));
      setScrollPct(metrics.scrollPct);
      setFormPct(metrics.formPct);
      setHasForm(metrics.hasForm);

      if (metrics.scrollEl !== currentScrollEl) {
        if (currentScrollEl) {
          currentScrollEl.removeEventListener("scroll", scheduleSync);
        }
        currentScrollEl = metrics.scrollEl;
        if (currentScrollEl) {
          currentScrollEl.addEventListener("scroll", scheduleSync, { passive: true });
        }
      }
    };

    const scheduleSync = () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(sync);
    };

    scheduleSync();

    root.addEventListener("input", scheduleSync, true);
    root.addEventListener("change", scheduleSync, true);
    root.addEventListener("click", scheduleSync, true);

    const observer = new MutationObserver(scheduleSync);
    observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-placeholder", "data-state"] });

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      root.removeEventListener("input", scheduleSync, true);
      root.removeEventListener("change", scheduleSync, true);
      root.removeEventListener("click", scheduleSync, true);
      if (currentScrollEl) {
        currentScrollEl.removeEventListener("scroll", scheduleSync);
      }
      observer.disconnect();
    };
  }, [contentRef]);

  const progressPct = hasForm ? Math.max(scrollPct, formPct) : scrollPct;
  const activeIdx = progressPct >= 75 ? 2 : progressPct >= 34 ? 1 : 0;

  const jumpToStep = (ratio: number) => {
    const node = contentRef.current;
    if (!node) return;
    const scrollEl =
      node.querySelector<HTMLElement>("form > div.overflow-y-auto") ??
      node.querySelector<HTMLElement>("div.overflow-y-auto");
    if (!scrollEl) return;
    const maxScroll = Math.max(0, scrollEl.scrollHeight - scrollEl.clientHeight);
    scrollEl.scrollTo({ top: maxScroll * ratio, behavior: "smooth" });
  };

  const bar = (
    <div
      data-slot="sheet-auto-progress"
      className={cn(
        "cnit-sheet-stepbar mt-3 flex items-center gap-1.5 sm:gap-2",
        !headerTarget &&
          "mt-0 shrink-0 border-b border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#18142B] px-[10px] py-2.5 sm:px-4 pr-20",
      )}
    >
      {AUTO_STEPS.map((step, idx) => {
        const isActive = activeIdx === step.id;
        const isDone = activeIdx > step.id;
        const lineFill =
          idx === 0
            ? Math.min(100, Math.max(0, progressPct * 2))
            : Math.min(100, Math.max(0, (progressPct - 50) * 2));
        return (
          <React.Fragment key={step.id}>
            <button
              type="button"
              onClick={() => jumpToStep(step.ratio)}
              className={cn(
                "inline-flex items-center gap-1 sm:gap-1.5 rounded-full px-2 sm:px-2.5 py-0.5 text-[10.5px] sm:text-[11px] font-semibold transition-all whitespace-nowrap cursor-pointer shrink-0",
                isActive
                  ? "bg-[#564EE3] text-white shadow-xs"
                  : isDone
                    ? "bg-indigo-50 text-[#4941CC] dark:bg-indigo-500/20 dark:text-indigo-200"
                    : "text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/[0.06]",
              )}
            >
              <span
                className={cn(
                  "inline-flex h-4 w-4 items-center justify-center rounded-full text-[9.5px] font-bold font-mono",
                  isActive
                    ? "bg-white/20 text-white"
                    : isDone
                      ? "bg-[#564EE3]/15 text-[#4941CC] dark:text-indigo-200"
                      : "bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-slate-300",
                )}
              >
                {step.num}
              </span>
              <span>{step.label}</span>
            </button>
            {idx < AUTO_STEPS.length - 1 && (
              <div className="flex-1 h-[2px] rounded-full bg-slate-200/85 dark:bg-white/10 overflow-hidden min-w-3">
                <div
                  className="h-full rounded-full bg-[#564EE3] transition-all duration-300"
                  style={{ width: `${Math.max(idx === 0 && isActive ? 35 : 0, lineFill)}%` }}
                />
              </div>
            )}
          </React.Fragment>
        );
      })}
    </div>
  );

  if (headerTarget && headerTarget.isConnected) {
    return createPortal(bar, headerTarget);
  }
  return bar;
}

interface SheetContentProps
  extends
    React.ComponentPropsWithoutRef<typeof SheetPrimitive.Content>,
    VariantProps<typeof sheetVariants> {}

const SheetContent = React.forwardRef<
  React.ElementRef<typeof SheetPrimitive.Content>,
  SheetContentProps
>(({ side = "right", className, children, ...props }, ref) => {
  const innerRef = React.useRef<HTMLDivElement | null>(null);
  const customStepBar = Boolean(
    (props as Record<string, unknown>)["data-custom-step-bar"],
  );

  const setRefs = React.useCallback(
    (node: HTMLDivElement | null) => {
      innerRef.current = node;
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
    },
    [ref],
  );

  return (
    <SheetPortal>
      <SheetOverlay />
      <SheetPrimitive.Content
        ref={setRefs}
        className={cn(
          sheetVariants({ side }),
          className,
          side === "right" &&
            "!gap-0 !h-[calc(100dvh-20px)] !inset-y-[10px] !right-[10px] !w-[calc(100vw-20px)] rounded-2xl sm:rounded-3xl",
        )}
        {...props}
      >
        <SheetPrimitive.Close
          className={cn(
            "absolute z-30 inline-flex items-center justify-center border border-slate-200/90 dark:border-white/12 bg-white dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 transition-all hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-white/12 focus:outline-none focus:ring-2 focus:ring-primary/25 disabled:pointer-events-none cursor-pointer shadow-xs",
            side === "right"
              ? "right-[10px] top-[10px] sm:right-4 sm:top-4 h-8 rounded-lg px-2.5 gap-1.5 text-xs font-medium"
              : "right-4 top-4 h-8 w-8 rounded-full",
          )}
        >
          <X className="h-3.5 w-3.5" />
          {side === "right" ? (
            <span className="font-sans tracking-tight">Esc</span>
          ) : (
            <span className="sr-only">Close</span>
          )}
        </SheetPrimitive.Close>
        {children}
        {side === "right" && !customStepBar && (
          <SheetDynamicProgressBar contentRef={innerRef} />
        )}
      </SheetPrimitive.Content>
    </SheetPortal>
  );
});
SheetContent.displayName = SheetPrimitive.Content.displayName;

const SheetHeader = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn("flex flex-col space-y-1 text-left", className)} {...props} />
);
SheetHeader.displayName = "SheetHeader";

const SheetFooter = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn("flex flex-col-reverse sm:flex-row sm:justify-end sm:space-x-2", className)}
    {...props}
  />
);
SheetFooter.displayName = "SheetFooter";

const SheetTitle = React.forwardRef<
  React.ElementRef<typeof SheetPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof SheetPrimitive.Title>
>(({ className, ...props }, ref) => (
  <SheetPrimitive.Title
    ref={ref}
    className={cn("font-sans text-lg font-bold tracking-tight text-foreground", className)}
    {...props}
  />
));
SheetTitle.displayName = SheetPrimitive.Title.displayName;

const SheetDescription = React.forwardRef<
  React.ElementRef<typeof SheetPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof SheetPrimitive.Description>
>(({ className, ...props }, ref) => (
  <SheetPrimitive.Description
    ref={ref}
    className={cn("text-xs sm:text-sm text-muted-foreground", className)}
    {...props}
  />
));
SheetDescription.displayName = SheetPrimitive.Description.displayName;

interface SheetSectionCardProps extends Omit<React.HTMLAttributes<HTMLDivElement>, "title"> {
  icon?: React.ReactNode;
  title?: React.ReactNode;
  action?: React.ReactNode;
}

const SheetSectionCard = ({
  icon,
  title,
  action,
  className,
  children,
  ...props
}: SheetSectionCardProps) => (
  <div
    className={cn(
      "rounded-2xl border border-slate-200/85 dark:border-white/10 bg-white dark:bg-[#19152E] p-[10px] sm:p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-[10px] sm:space-y-3.5",
      className,
    )}
    {...props}
  >
    {(title || icon || action) && (
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 min-w-0 [&_svg]:h-3.5 [&_svg]:w-3.5 [&_svg]:shrink-0 [&_svg]:text-[#564EE3]">
          {icon}
          <span className="truncate">{title}</span>
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
    )}
    {children}
  </div>
);
SheetSectionCard.displayName = "SheetSectionCard";

export {
  Sheet,
  SheetPortal,
  SheetOverlay,
  SheetTrigger,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetFooter,
  SheetTitle,
  SheetDescription,
  SheetSectionCard,
};
