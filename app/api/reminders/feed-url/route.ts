import { NextRequest, NextResponse } from "next/server";
import { AuthError, requireModule } from "@/lib/rbac";

export async function GET(req: NextRequest) {
  try {
    await requireModule("reminders_renewals", req.headers);

    const secret = process.env.REMINDERS_FEED_SECRET?.trim();
    if (!secret) {
      return NextResponse.json(
        { configured: false, url: null, feedUrl: null },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    const url = `${req.nextUrl.origin}/api/reminders/feed?key=${encodeURIComponent(secret)}`;
    return NextResponse.json(
      { configured: true, url, feedUrl: url },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: unknown) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("GET /api/reminders/feed-url error:", err);
    return NextResponse.json({ error: "Failed to resolve calendar feed URL" }, { status: 500 });
  }
}
