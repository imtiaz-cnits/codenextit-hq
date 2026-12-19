import { timingSafeEqual } from "crypto";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  addDaysToDateOnly,
  formatDateOnlyIso,
  serializeDecimal,
} from "@/lib/billing/helpers";

function safeTokenEqual(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) {
    timingSafeEqual(a, a);
    return false;
  }
  return timingSafeEqual(a, b);
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

function formatIcsDateOnly(date: Date): string {
  return formatDateOnlyIso(date).replace(/-/g, "");
}

function formatIcsStartEnd(
  date: Date,
  dueTime: string | null
): { isTimed: boolean; dtStart: string; dtEnd: string } {
  const ymd = formatIcsDateOnly(date);
  if (dueTime && /^\d{1,2}:\d{2}/.test(dueTime.trim())) {
    const [hStr, mStr] = dueTime.trim().split(":");
    const hh = Math.min(23, Math.max(0, Number.parseInt(hStr, 10) || 0));
    const mm = Math.min(59, Math.max(0, Number.parseInt(mStr, 10) || 0));
    const endHh = (hh + 1) % 24;
    const startPart = `${String(hh).padStart(2, "0")}${String(mm).padStart(2, "0")}00`;
    const endPart = `${String(endHh).padStart(2, "0")}${String(mm).padStart(2, "0")}00`;
    return {
      isTimed: true,
      dtStart: `${ymd}T${startPart}`,
      dtEnd: `${ymd}T${endPart}`,
    };
  }
  const nextDay = addDaysToDateOnly(date, 1);
  return {
    isTimed: false,
    dtStart: ymd,
    dtEnd: formatIcsDateOnly(nextDay),
  };
}

function formatAlarmTrigger(value: number, unit: string): string {
  const safeVal = Math.max(1, Math.round(value || 7));
  if (unit === "minutes") return `-PT${safeVal}M`;
  if (unit === "hours") return `-PT${safeVal}H`;
  return `-P${safeVal}D`;
}

/**
 * Dynamic RFC-5545 iCal feed (.ics) combining RecurringReminder + ClientDomain renewals.
 * Authenticates via `key` (or legacy `token`) query param compared in constant time
 * against `process.env.REMINDERS_FEED_SECRET`.
 */
export async function GET(req: NextRequest) {
  try {
    const expectedSecret = process.env.REMINDERS_FEED_SECRET?.trim();
    if (!expectedSecret) {
      return new Response("Calendar feed is not configured.", { status: 503 });
    }

    const { searchParams } = new URL(req.url);
    const providedKey = searchParams.get("key") ?? searchParams.get("token");

    if (!providedKey || !safeTokenEqual(providedKey, expectedSecret)) {
      return new Response("Unauthorized. Invalid calendar feed key.", { status: 401 });
    }

    const [reminders, domains] = await Promise.all([
      prisma.recurringReminder.findMany({
        orderBy: { dueDate: "asc" },
        select: {
          id: true,
          name: true,
          category: true,
          provider: true,
          cost: true,
          currency: true,
          dueDate: true,
          dueTime: true,
          billingCycle: true,
          reminderValue: true,
          reminderUnit: true,
          notes: true,
          client: { select: { companyName: true } },
        },
      }),
      prisma.clientDomain.findMany({
        orderBy: { renewalDate: "asc" },
        select: {
          id: true,
          domainName: true,
          registrar: true,
          renewalDate: true,
          reminderDays: true,
          price: true,
          currency: true,
          notes: true,
          client: { select: { companyName: true } },
        },
      }),
    ]);

    const dtStamp = new Date()
      .toISOString()
      .replace(/[-:]/g, "")
      .replace(/\.\d{3}Z$/, "Z");

    const lines: string[] = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//CodeNext IT HQ//Reminders & Domains Feed//EN",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      "X-WR-CALNAME:CodeNext IT HQ Renewals & Reminders",
      "X-WR-TIMEZONE:Asia/Dhaka",
      "X-WR-CALDESC:Recurring bills, software renewals, and client domain expiries.",
    ];

    for (const r of reminders) {
      const { isTimed, dtStart, dtEnd } = formatIcsStartEnd(r.dueDate, r.dueTime);
      const summary = `[${r.category.toUpperCase()}] ${r.name}`;
      const description = [
        `Provider: ${r.provider ?? "-"}`,
        `Cost: ${serializeDecimal(r.cost)} ${r.currency}`,
        `Cycle: ${r.billingCycle}`,
        `Client: ${r.client?.companyName ?? "Internal / Office"}`,
        r.notes ? `Notes: ${r.notes}` : null,
      ]
        .filter(Boolean)
        .join("\n");

      lines.push("BEGIN:VEVENT");
      lines.push(`UID:cnit_reminder_${r.id}@codenextit.com`);
      lines.push(`DTSTAMP:${dtStamp}`);
      if (isTimed) {
        lines.push(`DTSTART;TZID=Asia/Dhaka:${dtStart}`);
        lines.push(`DTEND;TZID=Asia/Dhaka:${dtEnd}`);
      } else {
        lines.push(`DTSTART;VALUE=DATE:${dtStart}`);
        lines.push(`DTEND;VALUE=DATE:${dtEnd}`);
      }
      lines.push(`SUMMARY:${escapeIcsText(summary)}`);
      lines.push(`DESCRIPTION:${escapeIcsText(description)}`);
      lines.push("STATUS:CONFIRMED");
      lines.push("BEGIN:VALARM");
      lines.push("ACTION:DISPLAY");
      lines.push(`DESCRIPTION:${escapeIcsText(`Reminder: ${summary}`)}`);
      lines.push(`TRIGGER:${formatAlarmTrigger(r.reminderValue, r.reminderUnit)}`);
      lines.push("END:VALARM");
      lines.push("END:VEVENT");
    }

    for (const d of domains) {
      const { dtStart, dtEnd } = formatIcsStartEnd(d.renewalDate, null);
      const summary = `[DOMAIN RENEWAL] ${d.domainName}`;
      const description = [
        `Registrar: ${d.registrar ?? "-"}`,
        `Client: ${d.client?.companyName ?? "Internal / Office"}`,
        d.price !== null ? `Renewal Price: ${serializeDecimal(d.price)} ${d.currency}` : null,
        d.notes ? `Notes: ${d.notes}` : null,
      ]
        .filter(Boolean)
        .join("\n");

      lines.push("BEGIN:VEVENT");
      lines.push(`UID:cnit_domain_${d.id}@codenextit.com`);
      lines.push(`DTSTAMP:${dtStamp}`);
      lines.push(`DTSTART;VALUE=DATE:${dtStart}`);
      lines.push(`DTEND;VALUE=DATE:${dtEnd}`);
      lines.push(`SUMMARY:${escapeIcsText(summary)}`);
      lines.push(`DESCRIPTION:${escapeIcsText(description)}`);
      lines.push("STATUS:CONFIRMED");
      lines.push("BEGIN:VALARM");
      lines.push("ACTION:DISPLAY");
      lines.push(`DESCRIPTION:${escapeIcsText(`Domain Expiring: ${d.domainName}`)}`);
      lines.push(`TRIGGER:-P${Math.max(1, d.reminderDays)}D`);
      lines.push("END:VALARM");
      lines.push("END:VEVENT");
    }

    lines.push("END:VCALENDAR");

    return new Response(lines.join("\r\n"), {
      status: 200,
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": 'attachment; filename="cnit-reminders.ics"',
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    });
  } catch (err: unknown) {
    console.error("GET /api/reminders/feed error:", err);
    return new Response("Internal Server Error", { status: 500 });
  }
}
