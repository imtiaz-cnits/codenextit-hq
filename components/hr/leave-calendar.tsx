"use client";

import { useMemo, useState } from "react";
import type { LeaveType } from "@prisma/client";
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  isToday,
  isWithinInterval,
  parseISO,
  startOfMonth,
  startOfWeek,
  subMonths,
} from "date-fns";
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from "lucide-react";
import type { SerializedLeaveRequest } from "@/app/actions/leave";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { avatarColor, formatDate, initials } from "@/lib/format";
import { cn } from "@/lib/utils";

const LEAVE_TYPE_STYLE: Record<LeaveType, string> = {
  SICK: "bg-rose-500/10 text-rose-500 border-rose-500/20",
  CASUAL: "bg-sky-500/10 text-sky-600 border-sky-500/20",
  ANNUAL: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20",
  UNPAID: "bg-muted text-muted-foreground border-border",
};

interface TeamLeaveCalendarProps {
  leaves: SerializedLeaveRequest[];
}

export function TeamLeaveCalendar({ leaves }: TeamLeaveCalendarProps) {
  const [cursor, setCursor] = useState(() => new Date());
  const monthStart = startOfMonth(cursor);
  const monthEnd = endOfMonth(cursor);
  const gridStart = startOfWeek(monthStart, { weekStartsOn: 0 });
  const gridEnd = endOfWeek(monthEnd, { weekStartsOn: 0 });
  const days = useMemo(
    () => eachDayOfInterval({ start: gridStart, end: gridEnd }),
    [gridStart, gridEnd]
  );

  function leavesOn(day: Date): SerializedLeaveRequest[] {
    return leaves.filter((l) => {
      try {
        return isWithinInterval(day, {
          start: parseISO(l.fromDate),
          end: parseISO(l.toDate),
        });
      } catch {
        return false;
      }
    });
  }

  return (
    <Card className="bg-card/45 border-border/50 shadow-md overflow-hidden">
      <CardHeader className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b bg-muted/5 p-4 sm:p-6">
        <div>
          <CardTitle className="text-lg sm:text-xl font-bold flex items-center gap-2 text-primary">
            <CalendarIcon className="h-5 w-5" /> Team Leave Calendar
          </CardTitle>
          <p className="text-xs text-muted-foreground">Overview of employee leave periods.</p>
        </div>
        <div className="flex items-center justify-between w-full sm:w-auto gap-4">
          <h2 className="text-sm font-bold">{format(cursor, "MMMM yyyy")}</h2>
          <div className="flex border rounded-xl overflow-hidden shadow-sm bg-background">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8 rounded-none border-r cursor-pointer"
              onClick={() => setCursor((c) => subMonths(c, 1))}
              aria-label="Previous month"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="h-8 px-3 text-[10px] sm:text-xs font-bold rounded-none border-r cursor-pointer"
              onClick={() => setCursor(new Date())}
            >
              Today
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8 rounded-none cursor-pointer"
              onClick={() => setCursor((c) => addMonths(c, 1))}
              aria-label="Next month"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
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
        <div className="grid grid-cols-7 auto-rows-fr">
          {days.map((day, idx) => {
            const dayLeaves = leavesOn(day);
            const inMonth = isSameMonth(day, cursor);
            const isTodayDate = isToday(day);
            const isWeekend = day.getDay() === 5 || day.getDay() === 6;

            return (
              <div
                key={idx}
                className={cn(
                  "min-h-[80px] sm:min-h-[110px] border-b border-r last:border-r-0 p-1.5 transition-colors",
                  !inMonth && "bg-muted/10 opacity-40",
                  isTodayDate && "bg-primary/5",
                  isWeekend && inMonth && !isTodayDate && "bg-muted/5"
                )}
              >
                <div className="flex justify-between items-start mb-1.5">
                  <span
                    className={cn(
                      "text-[10px] sm:text-xs font-bold w-5 h-5 sm:w-6 sm:h-6 flex items-center justify-center rounded-full transition-all",
                      isTodayDate && "bg-primary text-primary-foreground shadow-sm"
                    )}
                  >
                    {format(day, "d")}
                  </span>
                </div>

                <div className="space-y-1">
                  {dayLeaves.slice(0, 3).map((l) => {
                    const firstName = l.employeeName.split(" ")[0] ?? l.employeeName;
                    return (
                      <Popover key={l.id}>
                        <PopoverTrigger asChild>
                          <button
                            type="button"
                            className={cn(
                              "w-full text-left px-1.5 py-0.5 rounded text-[9px] sm:text-[10px] font-bold border truncate cursor-pointer transition-transform active:scale-95",
                              LEAVE_TYPE_STYLE[l.type],
                              l.status === "PENDING" && "border-dashed opacity-80"
                            )}
                          >
                            {firstName}
                            {l.isHalfDay ? " (½)" : ""}
                          </button>
                        </PopoverTrigger>
                        <PopoverContent side="top" className="w-56 p-3 rounded-xl shadow-xl space-y-2">
                          <div className="flex items-center gap-2">
                            <Avatar className="h-7 w-7 border">
                              {l.employeeAvatarUrl && (
                                <AvatarImage src={l.employeeAvatarUrl} className="object-cover" />
                              )}
                              <AvatarFallback
                                className={cn(
                                  "text-[10px] font-bold text-white",
                                  avatarColor(l.employeeName)
                                )}
                              >
                                {initials(l.employeeName)}
                              </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0">
                              <p className="font-bold text-xs truncate">{l.employeeName}</p>
                              <p className="text-[10px] text-muted-foreground">
                                {l.type} · {l.days}d ({l.status.toLowerCase()})
                              </p>
                            </div>
                          </div>
                          <p className="text-[11px] text-muted-foreground">
                            {formatDate(l.fromDate)}
                            {l.toDate !== l.fromDate ? ` – ${formatDate(l.toDate)}` : ""}
                          </p>
                          {l.reason && (
                            <p className="text-[11px] italic text-muted-foreground border-t pt-1.5">
                              &ldquo;{l.reason}&rdquo;
                            </p>
                          )}
                        </PopoverContent>
                      </Popover>
                    );
                  })}
                  {dayLeaves.length > 3 && (
                    <div className="text-[9px] font-bold text-muted-foreground px-1">
                      +{dayLeaves.length - 3} more
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
