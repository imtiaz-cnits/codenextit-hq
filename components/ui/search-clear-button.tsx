"use client";

import { X } from "lucide-react";

/** Compact clear button placed inside Invoice-styled search inputs */
export function SearchClearButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label="Clear search"
      onClick={onClick}
      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-0.5 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
    >
      <X className="h-3.5 w-3.5" />
    </button>
  );
}
