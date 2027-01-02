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

const reminderBodySchema = z.object({
  name: z.string().trim().min(1).max(191),
  category: z.string().trim().min(1).max(64).default("other"),
  provider: z.string().trim().max(120).optional().nullable(),
  cost: z.coerce.number().min(0).optional(),
  currency: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .refine((v) => v === "BDT", "Only BDT (৳) currency is supported.")
    .optional(),
  due_date: z.string().trim().min(8),
  due_time: z.string().trim().max(16).optional().nullable(),
  billing_cycle: z.string().trim().max(32).optional(),
  auto_renew: z.boolean().optional(),
  client_id: z.string().uuid().optional().nullable(),
  domain_id: z.string().uuid().optional().nullable(),
  reminder_value: z.coerce.number().int().min(1).max(365).optional(),
  reminder_unit: z.string().trim().max(16).optional(),
  notes: z.string().trim().max(3000).optional().nullable(),
});

function authErrorResponse(err: unknown) {
  if (err instanceof AuthError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  console.error("/api/reminders error:", err);
  return NextResponse.json({ error: "Internal server error" }, { status: 500 });
}

export async function GET(req: NextRequest) {
  try {
    await requireModule("reminders_renewals", req.headers);

    const rows = await prisma.recurringReminder.findMany({
      orderBy: { dueDate: "asc" },
      select: {
        id: true,
        name: true,
        category: true,
        provider: true,
        cost: true,
        currency: true,
        dueDate: true,
        dueTime: true,
        billingCycle: true,
        autoRenew: true,
        clientId: true,
        domainId: true,
        reminderValue: true,
        reminderUnit: true,
        notes: true,
        createdAt: true,
        client: { select: { companyName: true } },
        createdBy: { select: { name: true } },
      },
    });

    return NextResponse.json(
      rows.map((r) => ({
        id: r.id,
        name: r.name,
        category: r.category,
        provider: r.provider ?? "—",
        cost: serializeDecimal(r.cost),
        currency: r.currency,
        due_date: formatDateOnlyIso(r.dueDate),
        due_time: r.dueTime,
        billing_cycle: r.billingCycle,
        auto_renew: r.autoRenew,
        client_id: r.clientId,
        company_name: r.client?.companyName ?? "Internal / Office",
        reminder_value: r.reminderValue,
        reminder_unit: r.reminderUnit,
        domain_id: r.domainId,
        notes: r.notes ?? "",
        created_by_name: r.createdBy?.name ?? "Unknown Staff",
        created_at: r.createdAt.toISOString(),
      })),
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: unknown) {
    return authErrorResponse(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireModule("reminders_renewals", req.headers);
    const body = reminderBodySchema.safeParse(await req.json());
    if (!body.success) {
      return NextResponse.json({ error: body.error.issues[0]?.message ?? "Invalid input" }, { status: 400 });
    }

    const d = body.data;
    const created = await prisma.recurringReminder.create({
      data: {
        name: d.name,
        category: d.category,
        provider: d.provider || null,
        cost: toPrismaDecimal(d.cost ?? 0),
        currency: "BDT",
        dueDate: parseIsoDateOnly(d.due_date),
        dueTime: d.due_time || null,
        billingCycle: d.billing_cycle || "monthly",
        autoRenew: Boolean(d.auto_renew),
        clientId: d.client_id ?? null,
        domainId: d.domain_id ?? null,
        reminderValue: d.reminder_value ?? 7,
        reminderUnit: d.reminder_unit || "days",
        notes: d.notes || null,
        createdById: ctx.userId,
      },
      select: { id: true },
    });

    return NextResponse.json(created, { status: 201 });
  } catch (err: unknown) {
    return authErrorResponse(err);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    await requireModule("reminders_renewals", req.headers);
    const id = req.nextUrl.searchParams.get("id");
    if (!id || !z.string().uuid().safeParse(id).success) {
      return NextResponse.json({ error: "Valid reminder id is required" }, { status: 400 });
    }

    await prisma.recurringReminder.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    return authErrorResponse(err);
  }
}
