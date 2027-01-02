"use client";

import * as React from "react";
import { Card, CardContent } from "../ui/card";
import { Badge } from "../ui/badge";
import {
  Sun,
  Moon,
  Sunrise,
  Sunset,
  Coffee,
  Briefcase,
  CalendarDays,
  Timer,
} from "lucide-react";
import { cn } from "../../lib/utils";

const BD_TIMEZONE = "Asia/Dhaka";

const BENGALI_DAYS = ["রবিবার", "সোমবার", "মঙ্গলবার", "বুধবার", "বৃহস্পতিবার", "শুক্রবার", "শনিবার"];

const BENGALI_CALENDAR_MONTHS = [
  "বৈশাখ",
  "জ্যৈষ্ঠ",
  "আষাঢ়",
  "শ্রাবণ",
  "ভাদ্র",
  "আশ্বিন",
  "কার্তিক",
  "অগ্রহায়ণ",
  "পৌষ",
  "মাঘ",
  "ফাল্গুন",
  "চৈত্র",
];

const toBengaliNum = (str: string | number): string => {
  const map: Record<string, string> = {
    "0": "০",
    "1": "১",
    "2": "২",
    "3": "৩",
    "4": "৪",
    "5": "৫",
    "6": "৬",
    "7": "৭",
    "8": "৮",
    "9": "৯",
  };
  return String(str).replace(/[0-9]/g, (d) => map[d] || d);
};

function getBengaliDate(date: Date): { day: number; month: string; year: number } {
  const d = date.getDate();
  const m = date.getMonth() + 1;
  const y = date.getFullYear();
  let bnYear = y - 594;
  let bnMonthIdx = 0;
  let bnDay = 0;

  let bnYearStart: Date;
  if (m < 4 || (m === 4 && d < 14)) {
    bnYearStart = new Date(y - 1, 3, 14);
    bnYear = y - 594;
  } else {
    bnYearStart = new Date(y, 3, 14);
    bnYear = y - 593;
  }

  const daysSinceBnNewYear = Math.floor(
    (date.getTime() - bnYearStart.getTime()) / (1000 * 60 * 60 * 24)
  );
  const monthLengths = [31, 31, 31, 31, 31, 30, 30, 30, 30, 30, 30, 30];
  let acc = 0;
  for (let i = 0; i < 12; i++) {
    if (daysSinceBnNewYear < acc + monthLengths[i]) {
      bnMonthIdx = i;
      bnDay = daysSinceBnNewYear - acc + 1;
      break;
    }
    acc += monthLengths[i];
  }

  return {
    day: bnDay,
    month: BENGALI_CALENDAR_MONTHS[bnMonthIdx],
    year: bnYear,
  };
}

function getGreeting(hour: number): {
  greeting: string;
  icon: React.ReactNode;
  tone: string;
  bnGreeting: string;
} {
  if (hour >= 4 && hour < 6)
    return {
      greeting: "Early Morning",
      bnGreeting: "ভোর",
      icon: <Sunrise className="h-4 w-4" />,
      tone: "from-amber-200/50 to-orange-200/50 dark:from-amber-500/20 dark:to-orange-500/20 text-amber-700 dark:text-amber-300",
    };
  if (hour >= 6 && hour < 12)
    return {
      greeting: "Good Morning",
      bnGreeting: "শুভ সকাল",
      icon: <Sun className="h-4 w-4" />,
      tone: "from-amber-300/50 to-yellow-200/50 dark:from-amber-400/20 dark:to-yellow-400/20 text-amber-700 dark:text-amber-300",
    };
  if (hour >= 12 && hour < 16)
    return {
      greeting: "Good Afternoon",
      bnGreeting: "শুভ দুপুর",
      icon: <Sun className="h-4 w-4" />,
      tone: "from-orange-200/55 to-amber-200/45 dark:from-orange-500/20 dark:to-red-500/20 text-orange-600 dark:text-orange-300",
    };
  if (hour >= 16 && hour < 19)
    return {
      greeting: "Good Evening",
      bnGreeting: "শুভ বিকাল",
      icon: <Sunset className="h-4 w-4" />,
      tone: "from-orange-300/45 to-pink-200/45 dark:from-orange-500/20 dark:to-pink-500/20 text-orange-600 dark:text-pink-300",
    };
  if (hour >= 19 && hour < 22)
    return {
      greeting: "Good Evening",
      bnGreeting: "শুভ সন্ধ্যা",
      icon: <Sunset className="h-4 w-4" />,
      tone: "from-purple-200/50 to-indigo-200/50 dark:from-purple-500/20 dark:to-indigo-500/20 text-primary",
    };
  return {
    greeting: "Good Night",
    bnGreeting: "শুভ রাত্রি",
    icon: <Moon className="h-4 w-4" />,
    tone: "from-indigo-300/45 to-slate-300/45 dark:from-indigo-600/20 dark:to-slate-600/20 text-indigo-700 dark:text-indigo-300",
  };
}

function getWorkStatus(
  hour: number,
  minute: number,
  day: number
): { status: string; icon: React.ReactNode; color: string } {
  if (day === 5)
    return {
      status: "Weekend",
      icon: <Coffee className="h-3.5 w-3.5" />,
      color: "bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30",
    };
  const totalMin = hour * 60 + minute;
  if (totalMin < 11 * 60)
    return {
      status: "Before Office",
      icon: <Coffee className="h-3.5 w-3.5" />,
      color: "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30",
    };
  if (totalMin >= 11 * 60 && totalMin < 13 * 60)
    return {
      status: "Working Hours",
      icon: <Briefcase className="h-3.5 w-3.5" />,
      color: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30",
    };
  if (totalMin >= 13 * 60 && totalMin < 14 * 60)
    return {
      status: "Lunch Break",
      icon: <Coffee className="h-3.5 w-3.5" />,
      color: "bg-orange-500/15 text-orange-600 dark:text-orange-400 border-orange-500/30",
    };
  if (totalMin >= 14 * 60 && totalMin < 19 * 60)
    return {
      status: "Working Hours",
      icon: <Briefcase className="h-3.5 w-3.5" />,
      color: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30",
    };
  return {
    status: "After Office",
    icon: <Moon className="h-3.5 w-3.5" />,
    color: "bg-slate-500/15 text-slate-600 dark:text-slate-400 border-slate-500/30",
  };
}

function getOfficeContext(
  hour: number,
  minute: number,
  day: number
): { label: string; value: string; icon: React.ReactNode } {
  if (day === 5)
    return {
      label: "Office Resumes",
      value: "Tomorrow 11:00 AM",
      icon: <Sunrise className="h-3.5 w-3.5" />,
    };
  const totalMin = hour * 60 + minute;
  const fmt = (mins: number) => {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    if (h === 0) return `${m} min`;
    if (m === 0) return `${h}h`;
    return `${h}h ${m}m`;
  };
  if (totalMin < 11 * 60) {
    return {
      label: "Office Starts In",
      value: fmt(11 * 60 - totalMin),
      icon: <Timer className="h-3.5 w-3.5" />,
    };
  }
  if (totalMin < 19 * 60) {
    return {
      label: "Office Ends In",
      value: fmt(19 * 60 - totalMin),
      icon: <Timer className="h-3.5 w-3.5" />,
    };
  }
  const tomorrowDay = (day + 1) % 7;
  if (tomorrowDay === 5) {
    return {
      label: "Weekend Tomorrow",
      value: "Friday off",
      icon: <Coffee className="h-3.5 w-3.5" />,
    };
  }
  return {
    label: "Tomorrow Office",
    value: "11:00 AM",
    icon: <Sunrise className="h-3.5 w-3.5" />,
  };
}

function getDayOfYear(date: Date): number {
  const start = new Date(date.getFullYear(), 0, 0);
  return Math.floor((date.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
}

function getWeekNumber(date: Date): number {
  const target = new Date(date.valueOf());
  const dayNr = (date.getDay() + 6) % 7;
  target.setDate(target.getDate() - dayNr + 3);
  const firstThursday = target.valueOf();
  target.setMonth(0, 1);
  if (target.getDay() !== 4) {
    target.setMonth(0, 1 + ((4 - target.getDay() + 7) % 7));
  }
  return 1 + Math.ceil((firstThursday - target.valueOf()) / 604800000);
}

export function BdClockWidget({
  userName,
  ongoingHoliday,
  upcomingHoliday,
  daysUntilHoliday,
}: {
  userName?: string;
  ongoingHoliday?: {
    baseName: string;
    days: { date: string; name: string }[];
    firstDate: string;
    lastDate: string;
  } | null;
  upcomingHoliday?: {
    baseName: string;
    days: { date: string; name: string }[];
    firstDate: string;
    lastDate: string;
  } | null;
  daysUntilHoliday?: number | null;
}) {
  const [now, setNow] = React.useState<Date | null>(null);

  React.useEffect(() => {
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  if (!now) {
    return (
      <Card className="h-full overflow-hidden rounded-2xl border border-primary/20 bg-gradient-to-br from-primary/[0.06] via-card/85 to-primary-glow/[0.04]">
        <CardContent className="p-4 h-[156px]" />
      </Card>
    );
  }

  const bdParts = new Intl.DateTimeFormat("en-US", {
    timeZone: BD_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).formatToParts(now);

  const get = (type: string) => bdParts.find((p) => p.type === type)?.value || "";

  const hour24 = parseInt(get("hour"), 10);
  const minute = parseInt(get("minute"), 10);
  const second = parseInt(get("second"), 10);
  const weekday = get("weekday");
  const day = parseInt(get("day"), 10);
  const month = get("month");
  const year = parseInt(get("year"), 10);

  let h12 = hour24 % 12;
  if (h12 === 0) h12 = 12;
  const ampm = hour24 >= 12 ? "PM" : "AM";

  const dayIndex = [
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
  ].indexOf(weekday);

  const greeting = getGreeting(hour24);
  const workStatus = getWorkStatus(hour24, minute, dayIndex);
  const officeCtx = getOfficeContext(hour24, minute, dayIndex);
  const dayProgressPct = ((hour24 * 3600 + minute * 60 + second) / 86400) * 100;

  const bdNow = new Date(now.toLocaleString("en-US", { timeZone: BD_TIMEZONE }));
  const dayOfYear = getDayOfYear(bdNow);
  const weekNum = getWeekNumber(bdNow);
  const bnDate = getBengaliDate(bdNow);

  const bdDateStr = (() => {
    const dParts = new Intl.DateTimeFormat("en-CA", {
      timeZone: BD_TIMEZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(now);
    const y = dParts.find((p) => p.type === "year")?.value || "1970";
    const mo = dParts.find((p) => p.type === "month")?.value || "01";
    const d = dParts.find((p) => p.type === "day")?.value || "01";
    return `${y}-${mo}-${d}`;
  })();

  return (
    <Card className="relative h-full overflow-hidden rounded-2xl border border-primary/20 bg-gradient-to-br from-primary/[0.06] via-card/85 to-primary-glow/[0.04] shadow-[0_6px_24px_-12px_color-mix(in_oklab,var(--primary)_22%,transparent)]">
      {/* Subtle Ambient Corner Glows matching Invoice Banner */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-10 -top-10 h-28 w-28 rounded-full bg-primary/12 blur-2xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-10 -bottom-10 h-28 w-28 rounded-full bg-primary-glow/12 blur-2xl"
      />

      <CardContent className="relative p-4 flex h-full flex-col justify-between gap-3">
        {/* Top Compact Row: Greeting + Live Clock + Status Badge */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={cn(
                "flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br shrink-0 shadow-sm",
                greeting.tone
              )}
            >
              {greeting.icon}
            </div>
            <div className="min-w-0 space-y-0.5">
              <p className="text-[10px] uppercase font-bold text-muted-foreground tracking-widest leading-none">
                {greeting.greeting}
              </p>
              <p className="text-base font-semibold leading-snug truncate">
                <span className="font-bengali">{greeting.bnGreeting}</span>
                {userName && <span className="text-foreground/85">, {userName}</span>}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 ml-auto">
            <div className="flex items-baseline gap-1 rounded-xl border border-primary/15 bg-background/70 px-3 py-1.5 shadow-xs">
              <span className="text-2xl sm:text-[28px] font-bold font-mono tabular-nums text-primary tracking-tight leading-none">
                {String(h12).padStart(2, "0")}
                <span className="animate-pulse text-primary/50">:</span>
                {String(minute).padStart(2, "0")}
              </span>
              <span className="text-xs font-mono tabular-nums text-muted-foreground leading-none">
                :{String(second).padStart(2, "0")}
              </span>
              <span className="text-[11px] font-bold text-muted-foreground ml-0.5 leading-none">
                {ampm}
              </span>
            </div>

            <Badge
              variant="outline"
              className={cn(
                "gap-1 rounded-full text-[11px] font-semibold px-2.5 py-1",
                ongoingHoliday
                  ? "bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30"
                  : workStatus.color
              )}
            >
              {ongoingHoliday ? <Coffee className="h-3 w-3" /> : workStatus.icon}
              {ongoingHoliday ? "Holiday" : workStatus.status}
            </Badge>
          </div>
        </div>

        {/* Middle Compact 3-Tile Calendar & Context Row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <div className="flex items-center gap-2 rounded-xl bg-background/70 border border-border/50 px-3 py-2">
            <CalendarDays className="h-3.5 w-3.5 text-primary shrink-0" />
            <div className="min-w-0 space-y-0.5">
              <p className="text-[9.5px] uppercase font-bold text-muted-foreground tracking-wider leading-none">
                English Calendar
              </p>
              <p className="text-xs font-semibold truncate leading-tight">
                {weekday}, {month} {day}, {year}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-xl bg-background/70 border border-border/50 px-3 py-2">
            <CalendarDays className="h-3.5 w-3.5 text-primary shrink-0" />
            <div className="min-w-0 space-y-0.5">
              <p className="text-[9.5px] uppercase font-bold text-muted-foreground tracking-wider leading-none font-bengali">
                বাংলা ক্যালেন্ডার
              </p>
              <p className="text-xs font-semibold truncate leading-tight font-bengali">
                {BENGALI_DAYS[dayIndex]}, {toBengaliNum(bnDate.day)} {bnDate.month}{" "}
                {toBengaliNum(bnDate.year)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-xl bg-primary/[0.07] border border-primary/20 px-3 py-2">
            <span className="text-primary shrink-0">
              {ongoingHoliday ? (
                <Coffee className="h-3.5 w-3.5" />
              ) : upcomingHoliday ? (
                <CalendarDays className="h-3.5 w-3.5" />
              ) : (
                officeCtx.icon
              )}
            </span>
            <div className="min-w-0 space-y-0.5">
              {ongoingHoliday ? (
                <>
                  <p className="text-[9.5px] uppercase font-bold text-muted-foreground tracking-wider leading-none">
                    Currently on Holiday
                  </p>
                  <p className="text-xs font-bold truncate leading-tight font-bengali">
                    {ongoingHoliday.baseName}
                    {ongoingHoliday.days.length > 1 && (
                      <span className="text-muted-foreground font-mono ml-1 text-[10px]">
                        Day {ongoingHoliday.days.findIndex((d) => d.date.split("T")[0] === bdDateStr) + 1}/{ongoingHoliday.days.length}
                      </span>
                    )}
                  </p>
                </>
              ) : upcomingHoliday &&
                daysUntilHoliday !== null &&
                daysUntilHoliday !== undefined &&
                daysUntilHoliday <= 30 ? (
                <>
                  <p className="text-[9.5px] uppercase font-bold text-muted-foreground tracking-wider leading-none">
                    Next Holiday
                  </p>
                  <p className="text-xs font-bold truncate leading-tight font-bengali">
                    {upcomingHoliday.baseName}{" "}
                    <span className="text-muted-foreground font-mono ml-1 text-[10px]">
                      in {daysUntilHoliday}d
                    </span>
                  </p>
                </>
              ) : (
                <>
                  <p className="text-[9.5px] uppercase font-bold text-muted-foreground tracking-wider leading-none">
                    {officeCtx.label}
                  </p>
                  <p className="text-xs font-bold truncate leading-tight font-mono tabular-nums text-primary">
                    {officeCtx.value}
                  </p>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Compact Day Progress Strip */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span className="font-semibold">Day Progress</span>
            <span className="font-mono tabular-nums font-bold text-primary">
              {dayProgressPct.toFixed(1)}%
            </span>
          </div>
          <div className="h-1.5 bg-primary/12 rounded-full overflow-hidden">
            <div
              className="h-full rounded-full gradient-primary transition-all duration-1000 ease-linear"
              style={{ width: `${dayProgressPct}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[10px] text-muted-foreground/85 pt-0.5">
            <span>
              Day <span className="font-bold text-foreground font-mono">{dayOfYear}</span> of {year}
            </span>
            <span className="hidden sm:inline-flex items-center gap-2 opacity-75">
              <span>12 AM</span>
              <span>·</span>
              <span>12 PM</span>
              <span>·</span>
              <span>12 AM</span>
            </span>
            <span>
              Week <span className="font-bold text-foreground font-mono">{weekNum}</span>
              <span className="mx-1.5 opacity-40">·</span>
              <span className="font-bengali font-bold">{toBengaliNum(year)}</span>
            </span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
