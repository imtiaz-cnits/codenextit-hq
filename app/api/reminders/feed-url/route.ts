import { NextRequest, NextResponse } from "next/server";
import { getAuthUser, checkIsStaff, checkModuleAccess } from "@/lib/api-auth";

export async function GET(req: NextRequest) {
  try {
    const user = await getAuthUser(req);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const [isStaff, hasAccess] = await Promise.all([
      checkIsStaff(user.id),
      checkModuleAccess(user.id, "reminders_renewals"),
    ]);

    if (!isStaff || !hasAccess) {
      return NextResponse.json({ error: "Forbidden. Staff access required." }, { status: 403 });
    }

    const secret = process.env.REMINDERS_FEED_SECRET?.trim();
    if (!secret) {
      return NextResponse.json({ configured: false, feedUrl: null });
    }

    const feedUrl = `${req.nextUrl.origin}/api/reminders/feed?token=${encodeURIComponent(secret)}`;
    return NextResponse.json(
      { configured: true, feedUrl },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal server error";
    console.error("GET reminders feed-url error:", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
