import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "../../../../integrations/supabase/client.server";
import { getAuthUser, checkIsAdmin } from "@/lib/api-auth";

export async function GET(req: NextRequest) {
  try {
    const user = await getAuthUser(req);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const isAdmin = await checkIsAdmin(user.id);
    if (!isAdmin) {
      return NextResponse.json({ error: "Forbidden. Admin access required." }, { status: 403 });
    }

    const { data: logs, error: logsErr } = await (supabaseAdmin
      .from("credential_audit_logs" as any) as any)
      .select(`
        id,
        action,
        created_at,
        profiles (
          full_name
        ),
        credentials (
          title,
          client_id,
          clients (
            company_name
          )
        )
      `)
      .order("created_at", { ascending: false })
      .limit(100);

    if (logsErr) throw logsErr;

    const mappedLogs = (logs || []).map((l: any) => {
      const profile = l.profiles;
      const credential = l.credentials;
      const folder = credential?.clients;

      return {
        id: l.id,
        staff_name: profile?.full_name || "Unknown Staff",
        credential_title: credential?.title || "Deleted Credential",
        folder_name: folder?.company_name || (credential?.client_id ? "Unknown Folder" : "Personal / Internal"),
        action: l.action,
        created_at: l.created_at
      };
    });

    return NextResponse.json(mappedLogs);
  } catch (error: any) {
    console.error("GET audit logs error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
