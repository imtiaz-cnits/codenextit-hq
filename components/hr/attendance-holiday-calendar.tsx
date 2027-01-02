"use client";

import { useMemo, useState } from "react";
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  isToday,
  startOfMonth,
  startOfWeek,
  subMonths,
} from "date-fns";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import type { SerializedHoliday } from "@/app/actions/attendance";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

interface HolidayCalendarCardProps {
  holidays: SerializedHoliday[];
  isAdmin: boolean;
  onAddHoliday: () => void;
}

export function HolidayCalendarCard({
  holidays,
  isAdmin,
  onAddHoliday,
}: HolidayCalendarCardProps) {
  const [calCursor, setCalCursor] = useState(() => new Date());

  const monthStart = startOfMonth(calCursor);
  const monthEnd = endOfMonth(calCursor);
  const gridStart = startOfWeek(monthStart);
  const gridEnd = endOfWeek(monthEnd);
  const calendarDays = useMemo(
    () => eachDayOfInterval({ start: gridStart, end: gridEnd }),
    [gridStart, gridEnd]
  );

  const holidaysByDate = useMemo(() => {
    const map = new Map<string, SerializedHoliday[]>();
    for (const h of holidays) {
      const list = map.get(h.date) ?? [];
      list.push(h);
      map.set(h.date, list);
    }
    return map;
  }, [holidays]);

  return (
    <Card className="bg-card/60 border-border/60 shadow-md overflow-hidden">
      <CardHeader className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b bg-muted/5 p-4 sm:p-6">
        <div>
          <CardTitle className="text-lg sm:text-xl font-bold">Holiday Calendar</CardTitle>
          <CardDescription className="text-xs sm:text-sm">
            Visual overview of weekends and scheduled company holidays.
          </CardDescription>
        </div>
        <div className="flex items-center justify-between w-full sm:w-auto gap-3">
          <h2 className="text-sm font-bold">{format(calCursor, "MMMM yyyy")}</h2>
          <div className="flex border rounded-xl overflow-hidden shadow-sm">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8 rounded-none border-r cursor-pointer"
              onClick={() => setCalCursor((prev) => subMonths(prev, 1))}
              aria-label="Previous month"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="h-8 px-3 text-[10px] sm:text-xs font-bold rounded-none border-r cursor-pointer"
              onClick={() => setCalCursor(new Date())}
            >
              Today
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8 rounded-none cursor-pointer"
              onClick={() => setCalCursor((prev) => addMonths(prev, 1))}
              aria-label="Next month"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
          {isAdmin && (
            <Button
              type="button"
              size="sm"
              onClick={onAddHoliday}
              className="h-8 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5 mr-1" /> Add Holiday
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <div className="grid grid-cols-7 border-b bg-muted/30">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
            <div
              key={d}
              className="py-2 text-center text-[9px] sm:text-[10px] font-bold uppercase tracking-widest text-muted-foreground border-r last:border-r-0"
            >
              {d}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {calendarDays.map((day, idx) => {
            const key = format(day, "yyyy-MM-dd");
            const dayHolidays = holidaysByDate.get(key) ?? [];
            const isCurrentDay = isToday(day);
            const inMonth = isSameMonth(day, monthStart);
            const isFriday = day.getDay() === 5;
            const isWeekendCell = day.getDay() === 5 || day.getDay() === 6;

            return (
              <div
                key={idx}
                className={cn(
                  "min-h-[68px] sm:min-h-[90px] p-1 sm:p-2 border-r border-b last:border-r-0 transition-colors",
                  !inMonth && "bg-muted/10 opacity-40",
                  isCurrentDay && "bg-primary/5",
                  isWeekendCell && !isCurrentDay && inMonth && "bg-muted/5"
                )}
              >
                <div className="flex justify-between items-start mb-1">
                  <span
                    className={cn(
                      "text-[10px] sm:text-xs font-bold w-5 h-5 sm:w-6 sm:h-6 flex items-center justify-center rounded-full",
                      isCurrentDay && "bg-primary text-primary-foreground shadow-sm"
                    )}
                  >
                    {format(day, "d")}
                  </span>
                </div>
                <div className="space-y-1 overflow-hidden">
                  {isFriday && inMonth && (
                    <div className="px-1 py-0.5 rounded text-[8px] sm:text-[9px] font-bold bg-muted text-muted-foreground border border-muted-foreground/20 truncate">
                      Weekend
                    </div>
                  )}
                  {dayHolidays.map((h) => (
                    <Popover key={h.id}>
                      <PopoverTrigger asChild>
                        <button
                          type="button"
                          className="w-full text-left px-1 py-0.5 rounded text-[8px] sm:text-[9px] font-bold bg-orange-500/10 text-orange-600 border border-orange-500/20 truncate cursor-pointer hover:bg-orange-500/20 transition-colors"
                        >
                          {h.name}
                        </button>
                      </PopoverTrigger>
                      <PopoverContent side="top" className="w-auto max-w-xs p-2.5 text-xs">
                        <p className="font-bold text-orange-600">{h.name}</p>
                        <p className="text-muted-foreground mt-0.5">{formatDate(h.date)}</p>
                        {h.description && (
                          <p className="text-[11px] text-muted-foreground mt-1">
                            {h.description}
                          </p>
                        )}
                      </PopoverContent>
                    </Popover>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
