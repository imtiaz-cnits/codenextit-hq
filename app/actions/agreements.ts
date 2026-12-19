"use server";

import { revalidatePath } from "next/cache";
import type { AgreementStatus, Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireModule } from "@/lib/rbac";
import {
  formatDateOnlyIso,
  parseIsoDateOnly,
  serializeDecimal,
  toMoney,
  toPrismaDecimal,
} from "@/lib/billing/helpers";
import { fail, formatZodError, handleActionError, ok, type ActionResult } from "./_result";

const AGREEMENT_STATUS_VALUES = ["DRAFT", "ACTIVE", "COMPLETED", "TERMINATED"] as const;

const installmentEntrySchema = z.object({
  label: z.string().trim().min(1, "Installment label is required").max(191),
  amount: z.coerce.number().min(0, "Installment amount cannot be negative"),
  dueDate: z.string().trim().min(8, "Due date is required"),
  status: z.enum(["pending", "paid"]).default("pending"),
});

const agreementInputSchema = z.object({
  clientId: z.string().uuid("Client is required"),
  projectId: z.string().uuid("Invalid project ID").optional().nullable(),
  title: z.string().trim().min(1, "Agreement title is required").max(191),
  status: z.enum(AGREEMENT_STATUS_VALUES).default("DRAFT"),
  setupFee: z.coerce.number().min(0).default(0),
  advancePercentage: z.coerce.number().min(0).max(100).default(0),
  maintenanceFee: z.coerce.number().min(0).default(0),
  maintenanceBillingDay: z.coerce.number().int().min(1).max(31).default(1),
  startDate: z.string().trim().min(8, "Start date is required"),
  endDate: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((v) => (v && v.length >= 8 ? v : null)),
  customInstallments: z.array(installmentEntrySchema).default([]),
});

const updateAgreementSchema = agreementInputSchema.extend({
  id: z.string().uuid("Invalid agreement ID"),
});

export interface AgreementInstallment {
  label: string;
  amount: number;
  dueDate: string;
  status: "pending" | "paid";
}

export interface SerializedAgreement {
  id: string;
  clientId: string;
  clientName: string;
  projectId: string | null;
  projectName: string | null;
  title: string;
  status: AgreementStatus;
  setupFee: number;
  advancePercentage: number;
  maintenanceFee: number;
  maintenanceBillingDay: number;
  customInstallments: AgreementInstallment[];
  startDate: string;
  endDate: string | null;
  createdAt: string;
}

function normalizeInstallments(raw: Prisma.JsonValue): AgreementInstallment[] {
  if (!Array.isArray(raw)) return [];
  const items: AgreementInstallment[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
    const rec = entry as Record<string, unknown>;
    const label = typeof rec.label === "string" ? rec.label : "Milestone";
    const amount = toMoney(typeof rec.amount === "number" || typeof rec.amount === "string" ? rec.amount : 0);
    const dueRaw = typeof rec.dueDate === "string" ? rec.dueDate : typeof rec.due_date === "string" ? rec.due_date : "";
    const status = rec.status === "paid" ? "paid" : "pending";
    items.push({ label, amount, dueDate: dueRaw, status });
  }
  return items;
}

export async function listAgreements(): Promise<ActionResult<SerializedAgreement[]>> {
  try {
    await requireModule("agreements");

    const rows = await prisma.agreement.findMany({
      orderBy: [{ createdAt: "desc" }],
      select: {
        id: true,
        clientId: true,
        projectId: true,
        title: true,
        status: true,
        setupFee: true,
        advancePercentage: true,
        maintenanceFee: true,
        maintenanceBillingDay: true,
        customInstallments: true,
        startDate: true,
        endDate: true,
        createdAt: true,
        client: { select: { companyName: true } },
        project: { select: { name: true } },
      },
    });

    return ok(
      rows.map((ag) => ({
        id: ag.id,
        clientId: ag.clientId,
        clientName: ag.client.companyName,
        projectId: ag.projectId,
        projectName: ag.project?.name ?? null,
        title: ag.title,
        status: ag.status,
        setupFee: serializeDecimal(ag.setupFee),
        advancePercentage: serializeDecimal(ag.advancePercentage),
        maintenanceFee: serializeDecimal(ag.maintenanceFee),
        maintenanceBillingDay: ag.maintenanceBillingDay,
        customInstallments: normalizeInstallments(ag.customInstallments),
        startDate: formatDateOnlyIso(ag.startDate),
        endDate: ag.endDate ? formatDateOnlyIso(ag.endDate) : null,
        createdAt: ag.createdAt.toISOString(),
      }))
    );
  } catch (err: unknown) {
    return handleActionError(err, "Failed to load agreements");
  }
}

export async function createAgreement(
  input: z.input<typeof agreementInputSchema>
): Promise<ActionResult<{ id: string }>> {
  try {
    await requireModule("agreements");
    const parsed = agreementInputSchema.safeParse(input);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const d = parsed.data;
    const installmentsPayload = d.customInstallments.map((inst) => ({
      label: inst.label,
      amount: toMoney(inst.amount),
      dueDate: inst.dueDate,
      status: inst.status,
    }));

    const created = await prisma.agreement.create({
      data: {
        clientId: d.clientId,
        projectId: d.projectId ?? null,
        title: d.title,
        status: d.status,
        setupFee: toPrismaDecimal(d.setupFee),
        advancePercentage: toPrismaDecimal(d.advancePercentage),
        maintenanceFee: toPrismaDecimal(d.maintenanceFee),
        maintenanceBillingDay: d.maintenanceBillingDay,
        startDate: parseIsoDateOnly(d.startDate),
        endDate: d.endDate ? parseIsoDateOnly(d.endDate) : null,
        customInstallments: installmentsPayload as unknown as Prisma.InputJsonValue,
      },
      select: { id: true },
    });

    revalidatePath("/crm/agreements");
    return ok(created);
  } catch (err: unknown) {
    return handleActionError(err, "Failed to create agreement");
  }
}

export async function updateAgreement(
  input: z.input<typeof updateAgreementSchema>
): Promise<ActionResult<{ id: string }>> {
  try {
    await requireModule("agreements");
    const parsed = updateAgreementSchema.safeParse(input);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const d = parsed.data;
    const installmentsPayload = d.customInstallments.map((inst) => ({
      label: inst.label,
      amount: toMoney(inst.amount),
      dueDate: inst.dueDate,
      status: inst.status,
    }));

    await prisma.agreement.update({
      where: { id: d.id },
      data: {
        clientId: d.clientId,
        projectId: d.projectId ?? null,
        title: d.title,
        status: d.status,
        setupFee: toPrismaDecimal(d.setupFee),
        advancePercentage: toPrismaDecimal(d.advancePercentage),
        maintenanceFee: toPrismaDecimal(d.maintenanceFee),
        maintenanceBillingDay: d.maintenanceBillingDay,
        startDate: parseIsoDateOnly(d.startDate),
        endDate: d.endDate ? parseIsoDateOnly(d.endDate) : null,
        customInstallments: installmentsPayload as unknown as Prisma.InputJsonValue,
      },
    });

    revalidatePath("/crm/agreements");
    return ok({ id: d.id });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to update agreement");
  }
}

export async function toggleAgreementInstallmentStatus(
  agreementId: string,
  installmentIndex: number
): Promise<ActionResult<{ customInstallments: AgreementInstallment[] }>> {
  try {
    await requireModule("agreements");
    if (!z.string().uuid().safeParse(agreementId).success) {
      return fail("Invalid agreement ID.");
    }

    const ag = await prisma.agreement.findUnique({
      where: { id: agreementId },
      select: { customInstallments: true },
    });
    if (!ag) return fail("Agreement not found.");

    const list = normalizeInstallments(ag.customInstallments);
    if (installmentIndex < 0 || installmentIndex >= list.length) {
      return fail("Installment index out of bounds.");
    }

    const updated = list.map((item, idx) =>
      idx === installmentIndex
        ? { ...item, status: item.status === "paid" ? ("pending" as const) : ("paid" as const) }
        : item
    );

    await prisma.agreement.update({
      where: { id: agreementId },
      data: {
        customInstallments: updated as unknown as Prisma.InputJsonValue,
      },
    });

    revalidatePath("/crm/agreements");
    return ok({ customInstallments: updated });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to update installment status");
  }
}

export async function deleteAgreement(id: string): Promise<ActionResult<{ deleted: true }>> {
  try {
    await requireModule("agreements");
    if (!z.string().uuid().safeParse(id).success) return fail("Invalid agreement ID.");

    await prisma.agreement.delete({ where: { id } });
    revalidatePath("/crm/agreements");
    return ok({ deleted: true });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to delete agreement");
  }
}
