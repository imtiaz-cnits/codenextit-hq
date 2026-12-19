import { existsSync, readFileSync } from "fs";
import path from "path";

export interface DailyQuranVerse {
  id: number;
  chapter: number;
  verse: number;
  surah: string;
  surahEn: string;
  verseNo: string;
  verseNoEn: string;
  arabic: string;
  bangla: string;
}

export interface DailyHadith {
  id: number;
  source: string;
  sourceEn: string;
  arabic: string;
  bangla: string;
  lesson: string;
}

export interface DailyInspirationPayload {
  verse: DailyQuranVerse | null;
  totalVerses: number;
  hadith: DailyHadith | null;
  totalHadiths: number;
}

let cachedVerses: DailyQuranVerse[] | null = null;
let cachedHadiths: DailyHadith[] | null = null;

function loadJsonArray<T>(relativePath: string): T[] {
  const fullPath = path.join(process.cwd(), relativePath);
  if (!existsSync(fullPath)) return [];
  try {
    const raw = readFileSync(fullPath, "utf8");
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch (err: unknown) {
    console.error(`Failed to load ${relativePath}:`, err);
    return [];
  }
}

function getDhakaDayIndex(): number {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const year = Number(parts.find((p) => p.type === "year")?.value ?? "2026");
  const month = Number(parts.find((p) => p.type === "month")?.value ?? "6");
  const day = Number(parts.find((p) => p.type === "day")?.value ?? "12");

  const todayUtcMs = Date.UTC(year, month - 1, day);
  const startUtcMs = Date.UTC(2026, 5, 12); // June 12, 2026
  return Math.max(0, Math.floor((todayUtcMs - startUtcMs) / (1000 * 60 * 60 * 24)));
}

/**
 * Server-only helper that computes today's single Quran verse & Hadith without
 * bundling the 4.72 MB JSON datasets into client JavaScript.
 */
export function getDailyInspiration(): DailyInspirationPayload {
  if (!cachedVerses) {
    cachedVerses = loadJsonArray<DailyQuranVerse>("lib/data/quran.json");
  }
  if (!cachedHadiths) {
    cachedHadiths = loadJsonArray<DailyHadith>("lib/data/hadiths.json");
  }

  const dayIndex = getDhakaDayIndex();

  const verse =
    cachedVerses.length > 0 ? cachedVerses[dayIndex % cachedVerses.length] : null;
  const hadith =
    cachedHadiths.length > 0 ? cachedHadiths[dayIndex % cachedHadiths.length] : null;

  return {
    verse,
    totalVerses: cachedVerses.length,
    hadith,
    totalHadiths: cachedHadiths.length,
  };
}
