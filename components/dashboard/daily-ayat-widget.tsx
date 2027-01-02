"use client";

import { useState, useEffect } from "react";
import { BookOpenCheck, Sparkles, Award, ExternalLink } from "lucide-react";
import { Card, CardContent } from "../ui/card";
import { Button } from "../ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "../ui/dialog";
import type { DailyHadith, DailyQuranVerse } from "../../lib/daily-inspiration";

interface TafsirApiResponse {
  tafsir?: {
    text?: string;
  };
}

export function DailyAyatWidget({
  verse,
  totalVerses,
}: {
  verse: DailyQuranVerse | null;
  totalVerses: number;
}) {
  const [isTafsirOpen, setIsTafsirOpen] = useState(false);
  const [tafsir, setTafsir] = useState<string>("");
  const [loadingTafsir, setLoadingTafsir] = useState(false);

  useEffect(() => {
    if (isTafsirOpen && verse && !tafsir) {
      setLoadingTafsir(true);
      fetch(`https://api.quran.com/api/v4/tafsirs/166/by_ayah/${encodeURIComponent(verse.verseNoEn)}`)
        .then((res) => {
          if (!res.ok) throw new Error("Failed to fetch Tafsir");
          return res.json() as Promise<TafsirApiResponse>;
        })
        .then((data) => {
          if (data.tafsir?.text) {
            const cleanText = data.tafsir.text
              .replace(/<[^>]*>/g, "")
              .replace(/&nbsp;/g, " ")
              .replace(/\s+/g, " ")
              .trim();
            setTafsir(cleanText);
          } else {
            setTafsir("তাফসীর পাওয়া যায়নি।");
          }
        })
        .catch((err: unknown) => {
          console.error(err);
          setTafsir("তাফসীর লোড করার সময় সমস্যা হয়েছে। দয়া করে ইন্টারনেট কানেকশন চেক করুন।");
        })
        .finally(() => {
          setLoadingTafsir(false);
        });
    }
  }, [isTafsirOpen, verse, tafsir]);

  if (!verse) {
    return null;
  }

  return (
    <>
      <Card className="relative h-full w-full overflow-hidden rounded-2xl border border-primary/15 bg-gradient-to-br from-primary/[0.05] via-card/85 to-card/70 shadow-[0_4px_20px_-10px_color-mix(in_oklab,var(--primary)_18%,transparent)] hover:shadow-md hover:-translate-y-0.5 transition-all duration-300 font-bengali">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-8 -top-8 h-24 w-24 rounded-full bg-primary/10 blur-2xl"
        />
        <CardContent className="relative p-4 flex h-full flex-col justify-between gap-2.5">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-primary/10">
              <div className="flex items-center gap-2 text-primary">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/12 text-primary shrink-0">
                  <BookOpenCheck className="h-3.5 w-3.5" />
                </span>
                <span className="text-xs font-bold uppercase tracking-wider font-bengali">
                  আজকের আয়াত
                </span>
              </div>
              <div className="inline-flex items-center gap-1 text-[10px] text-primary font-semibold bg-primary/[0.08] border border-primary/20 px-2.5 py-0.5 rounded-full shrink-0">
                <Sparkles className="h-2.5 w-2.5 shrink-0" />
                <span>
                  {verse.surahEn} {verse.verseNoEn}
                </span>
              </div>
            </div>

            <p
              className="text-right text-[20px] sm:text-[22px] font-normal leading-[1.85] text-foreground tracking-normal antialiased select-all selection:bg-primary/20"
              dir="rtl"
              style={{ fontFamily: "'Amiri', 'Noto Naskh Arabic', serif" }}
            >
              {verse.arabic}
            </p>

            <p className="text-xs text-muted-foreground leading-relaxed text-left border-l-2 border-primary/35 pl-3 py-0.5 font-bengali">
              {verse.bangla}
            </p>
          </div>

          <div className="flex justify-between items-center gap-2 pt-2 border-t border-dashed border-border/60 font-bengali">
            <span className="text-[10px] text-muted-foreground/85 font-bengali truncate">
              সূরা: {verse.surah} • আয়াত: {verse.verseNo} • সিরিয়াল: {verse.id}/{totalVerses}
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsTafsirOpen(true)}
              className="h-7 px-2.5 text-xs text-primary bg-primary/[0.06] hover:bg-primary/15 hover:text-primary transition-all font-semibold inline-flex items-center gap-1 cursor-pointer rounded-lg shrink-0"
            >
              <span className="font-bengali">তাফসীর দেখুন</span>
              <ExternalLink className="h-3 w-3" />
            </Button>
          </div>
        </CardContent>
      </Card>

      <Dialog open={isTafsirOpen} onOpenChange={setIsTafsirOpen}>
        <DialogContent className="max-w-xl p-5 font-bengali">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold flex items-center gap-2 text-primary font-bengali">
              <BookOpenCheck className="h-5 w-5" />
              তাফসীর (আবু বকর যাকারিয়া)
            </DialogTitle>
            <DialogDescription className="text-xs font-bengali">
              সূরা: {verse.surahEn} ({verse.surah}) • আয়াত: {verse.verseNo}
            </DialogDescription>
          </DialogHeader>
          <div className="mt-2 p-4 bg-primary/[0.03] dark:bg-primary/[0.01] border border-primary/10 rounded-xl max-h-[60vh] overflow-y-auto scrollbar-thin">
            {loadingTafsir ? (
              <p className="italic text-muted-foreground animate-pulse text-[16px] font-bengali text-center py-6">
                তাফসীর লোড হচ্ছে...
              </p>
            ) : (
              <p className="font-bengali text-[16px] leading-relaxed text-foreground whitespace-pre-line select-text">
                {tafsir}
              </p>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function DailyHadithWidget({
  hadith,
  totalHadiths,
}: {
  hadith: DailyHadith | null;
  totalHadiths: number;
}) {
  const [isLessonOpen, setIsLessonOpen] = useState(false);

  if (!hadith) return null;

  return (
    <>
      <Card className="relative h-full w-full overflow-hidden rounded-2xl border border-primary/15 bg-gradient-to-br from-primary-glow/[0.05] via-card/85 to-card/70 shadow-[0_4px_20px_-10px_color-mix(in_oklab,var(--primary)_18%,transparent)] hover:shadow-md hover:-translate-y-0.5 transition-all duration-300 font-bengali">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-primary-glow/12 blur-2xl"
        />
        <CardContent className="relative p-4 flex h-full flex-col justify-between gap-2.5">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-primary/10">
              <div className="flex items-center gap-2 text-primary">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/12 text-primary shrink-0">
                  <Award className="h-3.5 w-3.5" />
                </span>
                <span className="text-xs font-bold uppercase tracking-wider font-bengali">
                  আজকের হাদিস
                </span>
              </div>
              <div className="inline-flex items-center gap-1 text-[10px] text-primary font-semibold bg-primary/[0.08] border border-primary/20 px-2.5 py-0.5 rounded-full shrink-0">
                <Sparkles className="h-2.5 w-2.5 shrink-0" />
                <span>{hadith.sourceEn.split(",")[0]}</span>
              </div>
            </div>

            <p
              className="text-right text-[20px] sm:text-[22px] font-normal leading-[1.85] text-foreground tracking-normal antialiased select-all selection:bg-primary/20"
              dir="rtl"
              style={{ fontFamily: "'Amiri', 'Noto Naskh Arabic', serif" }}
            >
              {hadith.arabic}
            </p>

            <p className="text-xs text-muted-foreground leading-relaxed text-left border-l-2 border-primary/35 pl-3 py-0.5 font-bengali">
              {hadith.bangla}
            </p>
          </div>

          <div className="flex justify-between items-center gap-2 pt-2 border-t border-dashed border-border/60 font-bengali">
            <span className="text-[10px] text-muted-foreground/85 font-bengali truncate">
              উৎস: {hadith.source} • সিরিয়াল: {hadith.id}/{totalHadiths}
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsLessonOpen(true)}
              className="h-7 px-2.5 text-xs text-primary bg-primary/[0.06] hover:bg-primary/15 hover:text-primary transition-all font-semibold inline-flex items-center gap-1 cursor-pointer rounded-lg shrink-0"
            >
              <span className="font-bengali">শিক্ষা ও তাৎপর্য</span>
              <ExternalLink className="h-3 w-3" />
            </Button>
          </div>
        </CardContent>
      </Card>

      <Dialog open={isLessonOpen} onOpenChange={setIsLessonOpen}>
        <DialogContent className="max-w-xl p-5 font-bengali">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold flex items-center gap-2 text-primary font-bengali">
              <Award className="h-5 w-5" />
              শিক্ষা ও তাৎপর্য
            </DialogTitle>
            <DialogDescription className="text-xs font-bengali">
              উৎস: {hadith.source}
            </DialogDescription>
          </DialogHeader>
          <div className="mt-2 p-4 bg-primary/[0.03] dark:bg-primary/[0.01] border border-primary/10 rounded-xl max-h-[60vh] overflow-y-auto scrollbar-thin">
            <p className="font-bengali text-[16px] leading-relaxed text-foreground select-text whitespace-pre-line">
              {hadith.lesson}
            </p>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
