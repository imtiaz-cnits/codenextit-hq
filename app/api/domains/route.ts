import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { AuthError, requireModule } from "@/lib/rbac";
import {
  formatDateOnlyIso,
  parseIsoDateOnly,
  serializeDecimal,
  toPrismaDecimal,
} from "@/lib/billing/helpers";

const postBodySchema = z.object({
  domain_name: z.string().trim().min(1).max(191),
  client_id: z.string().uuid().optional().nullable(),
  registrar: z.string().trim().max(120).optional().nullable(),
  renewal_date: z.string().trim().min(8),
  reminder_days: z.coerce.number().int().min(1).max(365).optional(),
  auto_renew: z.boolean().optional(),
  price: z.coerce.number().min(0).optional().nullable(),
  currency: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .refine((v) => v === "BDT", "Only BDT (৳) currency is supported.")
    .optional(),
  notes: z.string().trim().max(3000).optional().nullable(),
});

const putBodySchema = postBodySchema.omit({ currency: true }).extend({
  id: z.string().uuid(),
  currency: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .refine((v) => v === "BDT", "Only BDT (৳) currency is supported.")
    .optional(),
});

function authErrorResponse(err: unknown) {
  if (err instanceof AuthError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  console.error("/api/domains error:", err);
  return NextResponse.json({ error: "Internal server error" }, { status: 500 });
}

export async function GET(req: NextRequest) {
  try {
    await requireModule("domain_tracker", req.headers);

    const rows = await prisma.clientDomain.findMany({
      orderBy: { renewalDate: "asc" },
      select: {
        id: true,
        domainName: true,
        clientId: true,
        registrar: true,
        renewalDate: true,
        reminderDays: true,
        autoRenew: true,
        price: true,
        currency: true,
        notes: true,
        createdAt: true,
        client: { select: { companyName: true } },
        createdBy: { select: { name: true } },
      },
    });

    const formatted = rows.map((d) => ({
      id: d.id,
      domain_name: d.domainName,
      client_id: d.clientId,
      folder_name: d.client?.companyName ?? "Internal / Office",
      registrar: d.registrar ?? "—",
      renewal_date: formatDateOnlyIso(d.renewalDate),
      reminder_days: d.reminderDays,
      auto_renew: d.autoRenew,
      price: d.price !== null ? serializeDecimal(d.price) : null,
      currency: d.currency,
      notes: d.notes ?? "",
      created_by_name: d.createdBy?.name ?? "Unknown Staff",
      created_at: d.createdAt.toISOString(),
    }));

    return NextResponse.json(formatted, { headers: { "Cache-Control": "no-store" } });
  } catch (err: unknown) {
    return authErrorResponse(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireModule("domain_tracker", req.headers);
    const body = postBodySchema.safeParse(await req.json());
    if (!body.success) {
      return NextResponse.json({ error: body.error.issues[0]?.message ?? "Invalid input" }, { status: 400 });
    }

    const d = body.data;
    const created = await prisma.clientDomain.create({
      data: {
        domainName: d.domain_name.toLowerCase(),
        clientId: d.client_id ?? null,
        registrar: d.registrar || null,
        renewalDate: parseIsoDateOnly(d.renewal_date),
        reminderDays: d.reminder_days ?? 30,
        autoRenew: Boolean(d.auto_renew),
        price: d.price !== null && d.price !== undefined ? toPrismaDecimal(d.price) : null,
        currency: "BDT",
        notes: d.notes || null,
        createdById: ctx.userId,
      },
    });

    return NextResponse.json({ id: created.id }, { status: 201 });
  } catch (err: unknown) {
    return authErrorResponse(err);
  }
}

export async function PUT(req: NextRequest) {
  try {
    await requireModule("domain_tracker", req.headers);
    const body = putBodySchema.safeParse(await req.json());
    if (!body.success) {
      return NextResponse.json({ error: body.error.issues[0]?.message ?? "Invalid input" }, { status: 400 });
    }

    const d = body.data;
    const nextRenewal = parseIsoDateOnly(d.renewal_date);

    await prisma.$transaction(async (tx) => {
      await tx.clientDomain.update({
        where: { id: d.id },
        data: {
          domainName: d.domain_name.toLowerCase(),
          clientId: d.client_id ?? null,
          registrar: d.registrar || null,
          renewalDate: nextRenewal,
          reminderDays: d.reminder_days ?? 30,
          autoRenew: Boolean(d.auto_renew),
          price: d.price !== null && d.price !== undefined ? toPrismaDecimal(d.price) : null,
          ...(d.currency ? { currency: d.currency } : {}),
          notes: d.notes || null,
        },
      });
      await tx.recurringReminder.updateMany({
        where: { domainId: d.id },
        data: { dueDate: nextRenewal },
      });
    });

    return NextResponse.json({ id: d.id });
  } catch (err: unknown) {
    return authErrorResponse(err);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    await requireModule("domain_tracker", req.headers);
    const id = req.nextUrl.searchParams.get("id");
    if (!id || !z.string().uuid().safeParse(id).success) {
      return NextResponse.json({ error: "Valid domain id is required" }, { status: 400 });
    }

    await prisma.clientDomain.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    return authErrorResponse(err);
  }
}
