import { existsSync } from "fs";
import path from "path";
import { LoginCommandDeck } from "@/components/auth/login-command-deck";
import type {
  LoginInspirationData,
  LoginWorkspaceInfo,
} from "@/components/auth/login-types";
import { getDailyInspiration } from "@/lib/daily-inspiration";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const DEFAULT_WORKSPACE: LoginWorkspaceInfo = {
  companyName: "CodeNext IT",
  tagline: "Unified command center for engineering, HR, billing, vault & client operations.",
  logoUrl: null,
  website: "hq.codenextit.com",
  timezone: "Asia/Dhaka",
  officeStart: "11:00",
  officeEnd: "20:00",
  weekendDay: 5,
};

async function loadWorkspaceInfo(): Promise<LoginWorkspaceInfo> {
  try {
    const row = await prisma.workspaceSetting.findUnique({
      where: { singletonKey: "default" },
      select: {
        companyName: true,
        tagline: true,
        logoUrl: true,
        website: true,
        timezone: true,
        officeStart: true,
        officeEnd: true,
        weekendDay: true,
      },
    });
    if (!row) return DEFAULT_WORKSPACE;
    return {
      companyName: row.companyName || DEFAULT_WORKSPACE.companyName,
      tagline: row.tagline?.trim() || DEFAULT_WORKSPACE.tagline,
      logoUrl: row.logoUrl || null,
      website: row.website?.trim() || DEFAULT_WORKSPACE.website,
      timezone: row.timezone || DEFAULT_WORKSPACE.timezone,
      officeStart: row.officeStart || DEFAULT_WORKSPACE.officeStart,
      officeEnd: row.officeEnd || DEFAULT_WORKSPACE.officeEnd,
      weekendDay: Number.isInteger(row.weekendDay) ? row.weekendDay : DEFAULT_WORKSPACE.weekendDay,
    };
  } catch (err: unknown) {
    console.error("[login] failed to load WorkspaceSetting:", err);
    return DEFAULT_WORKSPACE;
  }
}

export default async function LoginPage() {
  const googleEnabled = Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim()
  );

  const [workspace, rawInspiration] = await Promise.all([
    loadWorkspaceInfo(),
    Promise.resolve(getDailyInspiration()),
  ]);

  const inspiration: LoginInspirationData = {
    hadith: rawInspiration.hadith
      ? {
          kind: "hadith",
          text: rawInspiration.hadith.lesson?.trim() || rawInspiration.hadith.bangla,
          citation: rawInspiration.hadith.sourceEn || rawInspiration.hadith.source,
        }
      : null,
    verse: rawInspiration.verse
      ? {
          kind: "verse",
          text: rawInspiration.verse.bangla,
          citation: `${rawInspiration.verse.surahEn} · ${rawInspiration.verse.verseNoEn}`,
        }
      : null,
  };

  const hasVideoBackdrop = existsSync(
    path.join(/*turbopackIgnore: true*/ process.cwd(), "public", "videos", "login-bg.mp4")
  );

  return (
    <LoginCommandDeck
      workspace={workspace}
      inspiration={inspiration}
      googleEnabled={googleEnabled}
      hasVideoBackdrop={hasVideoBackdrop}
      initialNowIso={new Date().toISOString()}
    />
  );
}
