export interface LoginWorkspaceInfo {
  companyName: string;
  tagline: string;
  logoUrl: string | null;
  website: string;
  timezone: string;
  officeStart: string;
  officeEnd: string;
  weekendDay: number;
}

export interface LoginInspirationItem {
  kind: "hadith" | "verse";
  text: string;
  citation: string;
  note?: string;
}

export interface LoginInspirationData {
  hadith: LoginInspirationItem | null;
  verse: LoginInspirationItem | null;
}

export type AmbienceMood = "dawn" | "workday" | "midnight";
export type ShiftState = "OFFICE OPEN" | "STARTS SOON" | "AFTER HOURS" | "WEEKEND";

const WEEKDAY_INDEX: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

function parseHm(value: string, fallbackMinutes: number): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return fallbackMinutes;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return fallbackMinutes;
  }
  return h * 60 + m;
}

export function formatMinutesTo12h(totalMinutes: number): string {
  const norm = ((totalMinutes % 1440) + 1440) % 1440;
  const h24 = Math.floor(norm / 60);
  const m = norm % 60;
  const suffix = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

function getTzParts(date: Date, timeZone: string): {
  weekday: string;
  weekdayNum: number;
  day: string;
  month: string;
  hour24: number;
  minute: number;
  second: number;
} {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(date);

  const pick = (type: string, fallback: string) =>
    parts.find((p) => p.type === type)?.value ?? fallback;

  const weekday = pick("weekday", "Sun");
  const rawHour = Number(pick("hour", "0"));
  const hour24 = rawHour === 24 ? 0 : rawHour;

  return {
    weekday,
    weekdayNum: WEEKDAY_INDEX[weekday] ?? 0,
    day: pick("day", "01"),
    month: pick("month", "Jan"),
    hour24,
    minute: Number(pick("minute", "0")),
    second: Number(pick("second", "0")),
  };
}

export interface ClockSnapshot {
  hms: string;
  ampm: string;
  dateShort: string;
  dateFull: string;
  hudDateTime: string;
  mood: AmbienceMood;
  greeting: string;
  shiftState: ShiftState;
  shiftRangeLabel: string;
  shiftSubnote: string;
  shiftProgressPct: number;
  year: number;
}

export function computeClockSnapshot(
  now: Date,
  workspace: LoginWorkspaceInfo
): ClockSnapshot {
  const hqTz = workspace.timezone || "Asia/Dhaka";
  const hq = getTzParts(now, hqTz);

  const h12 = hq.hour24 % 12 === 0 ? 12 : hq.hour24 % 12;
  const ampm = hq.hour24 >= 12 ? "PM" : "AM";
  const hms = `${String(h12).padStart(2, "0")}:${String(hq.minute).padStart(2, "0")}:${String(hq.second).padStart(2, "0")}`;
  const dateShort = `${hq.weekday.toUpperCase()}, ${hq.day} ${hq.month.toUpperCase()}`;
  const dateFull = new Intl.DateTimeFormat("en-US", {
    timeZone: hqTz,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(now);
  const hudDateTime = `${dateShort} · ${String(h12).padStart(2, "0")}:${String(hq.minute).padStart(2, "0")} ${ampm} BST`;

  const startMin = parseHm(workspace.officeStart, 11 * 60);
  const endMin = parseHm(workspace.officeEnd, 20 * 60);
  const nowMin = hq.hour24 * 60 + hq.minute;
  const graceEndLabel = formatMinutesTo12h(startMin + 15);
  const shiftRangeLabel = `${formatMinutesTo12h(startMin)} – ${formatMinutesTo12h(endMin)} BST`;

  let shiftState: ShiftState = "AFTER HOURS";
  let shiftSubnote = `Shift starts ${formatMinutesTo12h(startMin)} · Late mark after ${graceEndLabel}`;
  let shiftProgressPct = 0;

  if (hq.weekdayNum === workspace.weekendDay) {
    shiftState = "WEEKEND";
    shiftSubnote = `Weekly holiday · Regular shift ${shiftRangeLabel}`;
  } else if (nowMin >= startMin && nowMin < endMin) {
    shiftState = "OFFICE OPEN";
    const totalShift = Math.max(1, endMin - startMin);
    const elapsed = nowMin - startMin;
    const rem = endMin - nowMin;
    shiftProgressPct = Math.min(100, Math.round((elapsed / totalShift) * 100));
    const remH = Math.floor(rem / 60);
    const remM = rem % 60;
    const remLabel = remH > 0 ? `${remH}h ${remM}m left` : `${remM}m left`;
    shiftSubnote =
      elapsed <= 15
        ? `Shift live · Grace until ${graceEndLabel} · ${remLabel}`
        : `Shift live · ${remLabel} · Late mark was ${graceEndLabel}`;
  } else if (nowMin < startMin && startMin - nowMin <= 60) {
    shiftState = "STARTS SOON";
    shiftSubnote = `Opens in ${startMin - nowMin}m · Late mark after ${graceEndLabel}`;
  }

  let mood: AmbienceMood = "midnight";
  if (hq.hour24 >= 5 && hq.hour24 < 11) {
    mood = "dawn";
  } else if (nowMin >= startMin && nowMin < endMin && hq.weekdayNum !== workspace.weekendDay) {
    mood = "workday";
  } else if (hq.hour24 >= 11 && hq.hour24 < 19) {
    mood = "workday";
  }

  let greeting = "LATE NIGHT SESSION";
  if (hq.hour24 >= 5 && hq.hour24 < 12) {
    greeting = "GOOD MORNING · BUILDER";
  } else if (hq.hour24 >= 12 && hq.hour24 < 17) {
    greeting = "GOOD AFTERNOON · TEAM";
  } else if (hq.hour24 >= 17 && hq.hour24 < 21) {
    greeting = "GOOD EVENING · HQ";
  }

  const year = Number(
    new Intl.DateTimeFormat("en-US", { timeZone: hqTz, year: "numeric" }).format(now)
  );

  return {
    hms,
    ampm,
    dateShort,
    dateFull,
    hudDateTime,
    mood,
    greeting,
    shiftState,
    shiftRangeLabel,
    shiftSubnote,
    shiftProgressPct,
    year,
  };
}

export function splitBrandTitle(companyName: string): { lead: string; accent: string } {
  const clean = companyName.trim() || "CodeNext IT";
  if (/\bHQ$/i.test(clean)) {
    return { lead: clean.replace(/\s*HQ$/i, "").trim() || "CodeNext IT", accent: "HQ" };
  }
  return { lead: clean, accent: "HQ" };
}
