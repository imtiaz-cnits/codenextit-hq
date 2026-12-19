import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getEffectivePermissions, getServerSession } from "@/lib/rbac";

interface PublicWorkspaceSettingsResponse {
  company_name: string;
  tagline: string | null;
  logo_url: string | null;
  primary_color: string;
  accent_color: string;
  website: string | null;
  currency_code: string;
  timezone: string;
}

interface FullWorkspaceSettingsResponse extends PublicWorkspaceSettingsResponse {
  address: string | null;
  email: string | null;
  phone: string | null;
  vat_bin: string | null;
  footer_note: string | null;
  payment_instructions: string | null;
  terms: string | null;
  vat_rate: number;
  office_start?: string;
  office_end?: string;
  weekend_day?: number;
}

const FALLBACK_DEFAULTS = {
  companyName: "CodeNext IT",
  tagline: "Software · Cloud · Creative",
  address: "House 23, Road 5, Dhanmondi, Dhaka 1205, Bangladesh",
  email: "info@codenextit.com",
  website: "codenextit.com",
  phone: null as string | null,
  vatBin: null as string | null,
  logoFileId: null as string | null,
  logoUrl: null as string | null,
  primaryColor: "#4F46E5",
  accentColor: "#16A34A",
  footerNote: "Thank you for your business.",
  paymentInstructions: null as string | null,
  terms: null as string | null,
  currencyCode: "BDT",
  vatRate: 15,
  timezone: "Asia/Dhaka",
  officeStart: "11:00",
  officeEnd: "20:00",
  weekendDay: 5,
};

export async function GET(req: NextRequest) {
  try {
    const [setting, session] = await Promise.all([
      prisma.workspaceSetting.findUnique({
        where: { singletonKey: "default" },
        select: {
          companyName: true,
          tagline: true,
          address: true,
          email: true,
          website: true,
          phone: true,
          vatBin: true,
          logoFileId: true,
          logoUrl: true,
          primaryColor: true,
          accentColor: true,
          footerNote: true,
          paymentInstructions: true,
          terms: true,
          currencyCode: true,
          vatRate: true,
          timezone: true,
          officeStart: true,
          officeEnd: true,
          weekendDay: true,
        },
      }),
      getServerSession(req.headers),
    ]);

    const resolvedLogoUrl = setting?.logoFileId
      ? `/api/files/${setting.logoFileId}`
      : (setting?.logoUrl ?? FALLBACK_DEFAULTS.logoUrl);

    const publicPayload: PublicWorkspaceSettingsResponse = {
      company_name: setting?.companyName ?? FALLBACK_DEFAULTS.companyName,
      tagline: setting ? setting.tagline : FALLBACK_DEFAULTS.tagline,
      logo_url: resolvedLogoUrl,
      primary_color: setting?.primaryColor ?? FALLBACK_DEFAULTS.primaryColor,
      accent_color: setting?.accentColor ?? FALLBACK_DEFAULTS.accentColor,
      website: setting ? setting.website : FALLBACK_DEFAULTS.website,
      currency_code: setting?.currencyCode ?? FALLBACK_DEFAULTS.currencyCode,
      timezone: setting?.timezone ?? FALLBACK_DEFAULTS.timezone,
    };

    if (!session) {
      return NextResponse.json(publicPayload, {
        status: 200,
        headers: { "Cache-Control": "public, max-age=300" },
      });
    }

    const access = await getEffectivePermissions(session.user.id);
    if (!access.isStaff && !access.isClient) {
      return NextResponse.json(publicPayload, {
        status: 200,
        headers: { "Cache-Control": "private, no-store" },
      });
    }

    const fullPayload: FullWorkspaceSettingsResponse = {
      ...publicPayload,
      address: setting ? setting.address : FALLBACK_DEFAULTS.address,
      email: setting ? setting.email : FALLBACK_DEFAULTS.email,
      phone: setting ? setting.phone : FALLBACK_DEFAULTS.phone,
      vat_bin: setting ? setting.vatBin : FALLBACK_DEFAULTS.vatBin,
      footer_note: setting ? setting.footerNote : FALLBACK_DEFAULTS.footerNote,
      payment_instructions: setting
        ? setting.paymentInstructions
        : FALLBACK_DEFAULTS.paymentInstructions,
      terms: setting ? setting.terms : FALLBACK_DEFAULTS.terms,
      vat_rate: setting ? Number(setting.vatRate) : FALLBACK_DEFAULTS.vatRate,
      ...(access.isStaff
        ? {
            office_start: setting?.officeStart ?? FALLBACK_DEFAULTS.officeStart,
            office_end: setting?.officeEnd ?? FALLBACK_DEFAULTS.officeEnd,
            weekend_day: setting?.weekendDay ?? FALLBACK_DEFAULTS.weekendDay,
          }
        : {}),
    };

    return NextResponse.json(fullPayload, {
      status: 200,
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (err: unknown) {
    console.error("GET /api/workspace/settings error:", err);
    return NextResponse.json(
      { error: "Failed to load workspace settings" },
      { status: 500 }
    );
  }
}
