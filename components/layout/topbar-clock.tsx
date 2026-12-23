"use client";

import { useEffect, useState } from "react";
import { CalendarDays, Clock } from "lucide-react";

interface ClockParts {
  dateLabel: string;
  timeLabel: string;
}

function getDhakaClockParts(now: Date): ClockParts {
  const dateLabel = now.toLocaleDateString("en-GB", {
    timeZone: "Asia/Dhaka",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  const timeLabel = now.toLocaleTimeString("en-US", {
    timeZone: "Asia/Dhaka",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });
  return { dateLabel, timeLabel };
}

export function TopbarClock() {
  const [parts, setParts] = useState<ClockParts | null>(null);

  useEffect(() => {
    const tick = () => setParts(getDhakaClockParts(new Date()));
    const initId = window.setTimeout(tick, 0);
    const id = window.setInterval(tick, 1000);
    return () => {
      window.clearTimeout(initId);
      window.clearInterval(id);
    };
  }, []);

  return (
    <div
      className="hidden md:inline-flex items-center gap-2 h-9 px-3 rounded-xl border border-primary/35 bg-primary/[0.05] shadow-sm text-xs shrink-0 select-none mr-1"
      aria-label="Current date and time"
      title="Bangladesh Standard Time (Asia/Dhaka)"
    >
      <span className="hidden lg:inline-flex items-center gap-1.5 text-foreground/90 font-medium whitespace-nowrap">
        <CalendarDays className="h-3.5 w-3.5 text-primary shrink-0" />
        <span className="tabular-nums">{parts ? parts.dateLabel : "-- --- ----"}</span>
      </span>
      <span className="hidden lg:inline-block h-3.5 w-px bg-primary/25 shrink-0" />
      <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-primary tabular-nums whitespace-nowrap">
        <Clock className="h-3.5 w-3.5 lg:hidden shrink-0" />
        <span className="hidden lg:inline-block h-1.5 w-1.5 rounded-full bg-primary animate-pulse shrink-0" />
        <span>{parts ? parts.timeLabel : "--:--:-- --"}</span>
      </span>
    </div>
  );
}
