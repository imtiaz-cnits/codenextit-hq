"use client";

import { LayoutGrid, List } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface ViewModeToggleProps {
  value: "card" | "list";
  onChange: (mode: "card" | "list") => void;
  className?: string;
}

export function ViewModeToggle({
  value,
  onChange,
  className,
}: ViewModeToggleProps) {
  return (
    <div
      className={cn(
        "hidden md:flex items-center h-10 gap-1 rounded-xl border border-border/60 p-1 bg-background/70 shrink-0",
        className
      )}
    >
      <Button
        type="button"
        size="sm"
        variant={value === "card" ? "secondary" : "ghost"}
        onClick={() => onChange("card")}
        className="h-full px-2.5 rounded-lg cursor-pointer"
        aria-label="Card grid view"
        title="Grid View"
      >
        <LayoutGrid className="h-4 w-4" />
      </Button>
      <Button
        type="button"
        size="sm"
        variant={value === "list" ? "secondary" : "ghost"}
        onClick={() => onChange("list")}
        className="h-full px-2.5 rounded-lg cursor-pointer"
        aria-label="Table list view"
        title="List View"
      >
        <List className="h-4 w-4" />
      </Button>
    </div>
  );
}
