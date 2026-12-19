"use server";

import { revalidatePath } from "next/cache";
import type { LeadStage } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireModule } from "@/lib/rbac";
import { serializeDecimal, toPrismaDecimal } from "@/lib/billing/helpers";
import { fail, formatZodError, handleActionError, ok, type ActionResult } from "./_result";

const LEAD_STAGE_VALUES = [
  "NEW_INQUIRY",
  "MEETING_SCHEDULED",
  "PROPOSAL_SENT",
  "NEGOTIATION",
  "WON",
  "LOST",
] as const;

const optionalTrimmed = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null));

const leadInputSchema = z.object({
  title: z.string().trim().min(1, "Lead title is required").max(191),
  companyName: z.string().trim().min(1, "Company name is required").max(191),
  contactPerson: optionalTrimmed(191),
  email: z
    .string()
    .trim()
    .email("Invalid email address")
    .max(191)
    .optional()
    .nullable()
    .or(z.literal(""))
    .transform((v) => (v && v.length > 0 ? v.toLowerCase() : null)),
  phone: optionalTrimmed(64),
  source: optionalTrimmed(80),
  stage: z.enum(LEAD_STAGE_VALUES).default("NEW_INQUIRY"),
  estimatedValue: z.coerce.number().min(0).default(0),
  currency: z.string().trim().min(3).max(10).default("BDT"),
  notes: optionalTrimmed(5000),
});

const updateLeadSchema = leadInputSchema.extend({
  id: z.string().uuid("Invalid lead ID"),
});

export interface SerializedLead {
  id: string;
  title: string;
  companyName: string;
  contactPerson: string | null;
  email: string | null;
  phone: string | null;
  source: string | null;
  stage: LeadStage;
  estimatedValue: number;
  currency: string;
  position: number;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export async function listLeads(): Promise<ActionResult<SerializedLead[]>> {
  try {
    await requireModule("leads_pipeline");

    const rows = await prisma.lead.findMany({
      orderBy: [{ position: "asc" }, { createdAt: "desc" }],
    });

    return ok(
      rows.map((l) => ({
        id: l.id,
        title: l.title,
        companyName: l.companyName,
        contactPerson: l.contactPerson,
        email: l.email,
        phone: l.phone,
        source: l.source,
        stage: l.stage,
        estimatedValue: serializeDecimal(l.estimatedValue),
        currency: l.currency,
        position: l.position,
        notes: l.notes,
        createdAt: l.createdAt.toISOString(),
        updatedAt: l.updatedAt.toISOString(),
      }))
    );
  } catch (err: unknown) {
    return handleActionError(err, "Failed to load leads");
  }
}

export async function createLead(
  input: z.input<typeof leadInputSchema>
): Promise<ActionResult<{ id: string }>> {
  try {
    await requireModule("leads_pipeline");
    const parsed = leadInputSchema.safeParse(input);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const d = parsed.data;
    const created = await prisma.lead.create({
      data: {
        title: d.title,
        companyName: d.companyName,
        contactPerson: d.contactPerson,
        email: d.email,
        phone: d.phone,
        source: d.source,
        stage: d.stage,
        estimatedValue: toPrismaDecimal(d.estimatedValue),
        currency: d.currency.toUpperCase(),
        notes: d.notes,
      },
      select: { id: true },
    });

    revalidatePath("/leads");
    return ok(created);
  } catch (err: unknown) {
    return handleActionError(err, "Failed to create lead");
  }
}

export async function updateLead(
  input: z.input<typeof updateLeadSchema>
): Promise<ActionResult<{ id: string }>> {
  try {
    await requireModule("leads_pipeline");
    const parsed = updateLeadSchema.safeParse(input);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const d = parsed.data;
    await prisma.lead.update({
      where: { id: d.id },
      data: {
        title: d.title,
        companyName: d.companyName,
        contactPerson: d.contactPerson,
        email: d.email,
        phone: d.phone,
        source: d.source,
        stage: d.stage,
        estimatedValue: toPrismaDecimal(d.estimatedValue),
        currency: d.currency.toUpperCase(),
        notes: d.notes,
      },
    });

    revalidatePath("/leads");
    return ok({ id: d.id });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to update lead");
  }
}

export async function updateLeadStage(
  id: string,
  stage: LeadStage
): Promise<ActionResult<{ id: string; stage: LeadStage }>> {
  try {
    await requireModule("leads_pipeline");
    const parsed = z
      .object({
        id: z.string().uuid("Invalid lead ID"),
        stage: z.enum(LEAD_STAGE_VALUES),
      })
      .safeParse({ id, stage });
    if (!parsed.success) return fail(formatZodError(parsed.error));

    await prisma.lead.update({
      where: { id: parsed.data.id },
      data: { stage: parsed.data.stage },
    });

    revalidatePath("/leads");
    return ok(parsed.data);
  } catch (err: unknown) {
    return handleActionError(err, "Failed to move lead stage");
  }
}

export async function deleteLead(id: string): Promise<ActionResult<{ deleted: true }>> {
  try {
    await requireModule("leads_pipeline");
    if (!z.string().uuid().safeParse(id).success) return fail("Invalid lead ID.");

    await prisma.lead.delete({ where: { id } });
    revalidatePath("/leads");
    return ok({ deleted: true });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to delete lead");
  }
}

export async function convertLeadToClient(
  leadId: string
): Promise<ActionResult<{ clientId: string; companyName: string }>> {
  try {
    const ctx = await requireModule("leads_pipeline");
    if (!z.string().uuid().safeParse(leadId).success) {
      return fail("Invalid lead ID.");
    }

    const result = await prisma.$transaction(async (tx) => {
      const lead = await tx.lead.findUnique({ where: { id: leadId } });
      if (!lead) throw new Error("Lead not found.");

      const client = await tx.client.create({
        data: {
          name: lead.contactPerson || lead.companyName,
          companyName: lead.companyName,
          contactPerson: lead.contactPerson,
          email: lead.email,
          phone: lead.phone,
          source: lead.source,
          currency: lead.currency,
          notes: lead.notes,
          status: "active",
          createdById: ctx.userId,
        },
        select: { id: true, companyName: true },
      });

      await tx.lead.update({
        where: { id: lead.id },
        data: { stage: "WON" },
      });

      return client;
    });

    revalidatePath("/leads");
    revalidatePath("/clients");
    revalidatePath("/dashboard");
    return ok({ clientId: result.id, companyName: result.companyName });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to convert lead to client");
  }
}
