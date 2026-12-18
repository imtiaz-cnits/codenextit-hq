import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "../../../../../integrations/supabase/client.server";
import { getAuthUser, checkIsStaff, checkIsAdmin } from "@/lib/api-auth";

export async function GET(req: NextRequest) {
  try {
    const user = await getAuthUser(req);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const clientId = searchParams.get("client_id");

    if (!clientId) {
      return NextResponse.json({ error: "client_id is required" }, { status: 400 });
    }

    const [isStaff, isAdmin] = await Promise.all([
      checkIsStaff(user.id),
      checkIsAdmin(user.id),
    ]);
    if (!isStaff) {
      return NextResponse.json({ error: "Forbidden. Staff access required." }, { status: 403 });
    }
    const { data: client } = await supabaseAdmin
      .from("clients")
      .select("created_by")
      .eq("id", clientId)
      .maybeSingle();

    const isCreator = client?.created_by === user.id;
    let canViewShare = isCreator || (isAdmin && !client?.created_by);

    if (!canViewShare) {
      const { data: fAccess } = await (supabaseAdmin
        .from("folder_access" as any) as any)
        .select("permission_level")
        .eq("client_id", clientId)
        .eq("user_id", user.id)
        .maybeSingle();
      if (fAccess?.permission_level === "edit") {
        canViewShare = true;
      }
    }

    if (!canViewShare) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { data: accessList, error } = await (supabaseAdmin
      .from("folder_access" as any) as any)
      .select("user_id, permission_level")
      .eq("client_id", clientId);
    if (error) throw error;

    return NextResponse.json(accessList || []);
  } catch (error: any) {
    console.error("GET folder share error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getAuthUser(req);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { client_id, shares } = await req.json();

    if (!client_id || !Array.isArray(shares)) {
      return NextResponse.json({ error: "client_id and shares list are required" }, { status: 400 });
    }

    const [isStaff, isAdmin] = await Promise.all([
      checkIsStaff(user.id),
      checkIsAdmin(user.id),
    ]);
    if (!isStaff) {
      return NextResponse.json({ error: "Forbidden. Staff access required." }, { status: 403 });
    }
    const { data: client } = await supabaseAdmin
      .from("clients")
      .select("created_by")
      .eq("id", client_id)
      .maybeSingle();

    const isCreator = client?.created_by === user.id;
    const canShare = isCreator || isAdmin;

    if (!canShare) {
      return NextResponse.json({ error: "Forbidden. Only the folder owner or an admin can manage sharing settings." }, { status: 403 });
    }

    // Sync sharing relationships
    // 1. Delete existing shares
    const { error: deleteErr } = await (supabaseAdmin
      .from("folder_access" as any) as any)
      .delete()
      .eq("client_id", client_id);
    if (deleteErr) throw deleteErr;

    // 2. Insert new shares
    if (shares.length > 0) {
      const records = shares.map((s: any) => ({
        client_id,
        user_id: s.user_id,
        permission_level: s.permission_level || "view"
      }));

      const { error: insertErr } = await (supabaseAdmin
        .from("folder_access" as any) as any)
        .insert(records);
      if (insertErr) throw insertErr;
    }

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("POST folder share error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
