"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

interface EditableInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  align?: "left" | "center" | "right";
  ariaLabel?: string;
}

export function EditableLine({
  value,
  onChange,
  placeholder,
  className,
  align = "left",
  ariaLabel,
}: EditableInputProps) {
  return (
    <input
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      aria-label={ariaLabel ?? placeholder ?? "Editable field"}
      className={cn(
        "a4-editable-input w-full bg-transparent border border-transparent rounded-sm px-1 -mx-1 transition-colors",
        "hover:border-dashed hover:border-slate-400/70 focus:outline-none focus:border-solid focus:border-slate-400 focus:bg-slate-900/[0.03]",
        align === "right" && "text-right",
        align === "center" && "text-center",
        className
      )}
    />
  );
}

interface EditableAreaProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  rows?: number;
  ariaLabel?: string;
}

export function EditableArea({
  value,
  onChange,
  placeholder,
  className,
  rows = 1,
  ariaLabel,
}: EditableAreaProps) {
  const ref = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);

  return (
    <textarea
      ref={ref}
      value={value}
      rows={rows}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      aria-label={ariaLabel ?? placeholder ?? "Editable field"}
      className={cn(
        "a4-editable-textarea w-full resize-none overflow-hidden bg-transparent border border-transparent rounded-sm px-1 -mx-1 leading-snug transition-colors",
        "hover:border-dashed hover:border-slate-400/70 focus:outline-none focus:border-solid focus:border-slate-400 focus:bg-slate-900/[0.03]",
        className
      )}
    />
  );
}
