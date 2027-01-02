"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireModule } from "@/lib/rbac";
import {
  diffCalendarDays,
  formatDateOnlyIso,
  getDhakaTodayIso,
  parseIsoDateOnly,
  serializeDecimal,
  toPrismaDecimal,
} from "@/lib/billing/helpers";
import { encodeDomainProjectLink, parseDomainProjectLink } from "@/lib/domain-project-link";
import { fail, formatZodError, handleActionError, ok, type ActionResult } from "./_result";

const optionalTrimmed = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null));

const domainInputSchema = z.object({
  domainName: z.string().trim().min(1, "Domain name is required").max(191),
  clientId: z.string().uuid("Invalid client ID").optional().nullable(),
  projectId: z.string().uuid("Invalid project ID").optional().nullable(),
  registrar: optionalTrimmed(120),
  renewalDate: z.string().trim().min(8, "Renewal date is required"),
  reminderDays: z.coerce.number().int().min(1).max(365).default(30),
  autoRenew: z.boolean().default(false),
  price: z
    .union([z.coerce.number().min(0), z.literal(""), z.null(), z.undefined()])
    .transform((v) => (v === "" || v === null || v === undefined ? null : Number(v))),
  currency: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .refine((v) => v === "BDT", "Only BDT (৳) currency is supported.")
    .default("BDT"),
  notes: optionalTrimmed(3000),
});

const updateDomainSchema = domainInputSchema
  .omit({ currency: true })
  .extend({
    id: z.string().uuid("Invalid domain ID"),
    currency: z
      .string()
      .trim()
      .transform((v) => v.toUpperCase())
      .refine((v) => v === "BDT", "Only BDT (৳) currency is supported.")
      .optional(),
  });

const renewDomainSchema = z.object({
  id: z.string().uuid("Invalid domain ID"),
  newRenewalDate: z.string().trim().min(8, "New renewal date is required"),
  cost: z.coerce.number().min(0).optional().nullable(),
  currency: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .refine((v) => v === "BDT", "Only BDT (৳) currency is supported.")
    .default("BDT"),
  recordExpense: z.boolean().default(true),
  notes: optionalTrimmed(2000),
});

export type DomainUrgency = "EXPIRED" | "EXPIRING_30" | "EXPIRING_60" | "HEALTHY";

export interface SerializedDomain {
  id: string;
  domainName: string;
  clientId: string | null;
  clientName: string | null;
  projectId: string | null;
  projectName: string | null;
  registrar: string | null;
  renewalDate: string;
  daysRemaining: number;
  urgency: DomainUrgency;
  reminderDays: number;
  autoRenew: boolean;
  price: number | null;
  currency: string;
  notes: string | null;
  createdByName: string | null;
  createdAt: string;
}

function classifyUrgency(daysRemaining: number): DomainUrgency {
  if (daysRemaining < 0) return "EXPIRED";
  if (daysRemaining <= 30) return "EXPIRING_30";
  if (daysRemaining <= 60) return "EXPIRING_60";
  return "HEALTHY";
}

export async function listDomains(): Promise<ActionResult<SerializedDomain[]>> {
  try {
    await requireModule("domain_tracker");

    const todayDate = parseIsoDateOnly(getDhakaTodayIso());
    const [rows, projects] = await Promise.all([
      prisma.clientDomain.findMany({
        orderBy: [{ renewalDate: "asc" }, { domainName: "asc" }],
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
      }),
      prisma.project.findMany({
        select: { id: true, name: true },
      }),
    ]);

    const projectNameMap = new Map<string, string>();
    for (const p of projects) {
      projectNameMap.set(p.id, p.name);
    }

    const data: SerializedDomain[] = rows.map((d) => {
      const daysRemaining = diffCalendarDays(d.renewalDate, todayDate);
      const { projectId, cleanNotes } = parseDomainProjectLink(d.notes);
      return {
        id: d.id,
        domainName: d.domainName,
        clientId: d.clientId,
        clientName: d.client?.companyName ?? null,
        projectId: projectId && projectNameMap.has(projectId) ? projectId : null,
        projectName: projectId ? projectNameMap.get(projectId) ?? null : null,
        registrar: d.registrar,
        renewalDate: formatDateOnlyIso(d.renewalDate),
        daysRemaining,
        urgency: classifyUrgency(daysRemaining),
        reminderDays: d.reminderDays,
        autoRenew: d.autoRenew,
        price: d.price !== null ? serializeDecimal(d.price) : null,
        currency: d.currency,
        notes: cleanNotes || null,
        createdByName: d.createdBy?.name ?? null,
        createdAt: d.createdAt.toISOString(),
      };
    });

    return ok(data);
  } catch (err: unknown) {
    return handleActionError(err, "Failed to load domains");
  }
}

export async function createDomain(
  input: z.input<typeof domainInputSchema>
): Promise<ActionResult<{ id: string }>> {
  try {
    const ctx = await requireModule("domain_tracker");
    const parsed = domainInputSchema.safeParse(input);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const d = parsed.data;
    const encodedNotes = encodeDomainProjectLink(d.notes, d.projectId);
    const created = await prisma.clientDomain.create({
      data: {
        domainName: d.domainName.toLowerCase(),
        clientId: d.clientId ?? null,
        registrar: d.registrar,
        renewalDate: parseIsoDateOnly(d.renewalDate),
        reminderDays: d.reminderDays,
        autoRenew: d.autoRenew,
        price: d.price !== null ? toPrismaDecimal(d.price) : null,
        currency: "BDT",
        notes: encodedNotes,
        createdById: ctx.userId,
      },
      select: { id: true },
    });

    revalidatePath("/domains");
    revalidatePath("/projects");
    revalidatePath("/clients");
    if (d.clientId) revalidatePath(`/clients/${d.clientId}`);
    revalidatePath("/dashboard");
    return ok(created);
  } catch (err: unknown) {
    return handleActionError(err, "Failed to create domain");
  }
}

export async function updateDomain(
  input: z.input<typeof updateDomainSchema>
): Promise<ActionResult<{ id: string }>> {
  try {
    await requireModule("domain_tracker");
    const parsed = updateDomainSchema.safeParse(input);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const d = parsed.data;
    const nextRenewalDate = parseIsoDateOnly(d.renewalDate);
    const encodedNotes = encodeDomainProjectLink(d.notes, d.projectId);

    await prisma.$transaction(async (tx) => {
      await tx.clientDomain.update({
        where: { id: d.id },
        data: {
          domainName: d.domainName.toLowerCase(),
          clientId: d.clientId ?? null,
          registrar: d.registrar,
          renewalDate: nextRenewalDate,
          reminderDays: d.reminderDays,
          autoRenew: d.autoRenew,
          price: d.price !== null ? toPrismaDecimal(d.price) : null,
          ...(d.currency ? { currency: d.currency } : {}),
          notes: encodedNotes,
        },
      });

      await tx.recurringReminder.updateMany({
        where: { domainId: d.id },
        data: { dueDate: nextRenewalDate },
      });
    });

    revalidatePath("/domains");
    revalidatePath("/projects");
    revalidatePath("/clients");
    if (d.clientId) revalidatePath(`/clients/${d.clientId}`);
    revalidatePath("/reminders");
    revalidatePath("/dashboard");
    return ok({ id: d.id });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to update domain");
  }
}

export async function renewDomain(
  input: z.input<typeof renewDomainSchema>
): Promise<ActionResult<{ id: string; renewalDate: string; expenseLogged: boolean }>> {
  try {
    const ctx = await requireModule("domain_tracker");
    const parsed = renewDomainSchema.safeParse(input);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const d = parsed.data;
    const newRenewalDate = parseIsoDateOnly(d.newRenewalDate);
    const todayDate = parseIsoDateOnly(getDhakaTodayIso());

    const result = await prisma.$transaction(async (tx) => {
      const domain = await tx.clientDomain.findUnique({
        where: { id: d.id },
        select: {
          id: true,
          domainName: true,
          registrar: true,
          clientId: true,
          price: true,
          currency: true,
          notes: true,
        },
      });
      if (!domain) throw new Error("Domain not found.");

      const isLegacyNonBdt = (domain.currency || "BDT").toUpperCase() !== "BDT";
      const effectiveCost =
        d.cost !== null && d.cost !== undefined
          ? d.cost
          : !isLegacyNonBdt && domain.price !== null
            ? serializeDecimal(domain.price)
            : 0;
      const mergedNotes = d.notes
        ? [domain.notes, `[Renewed ${formatDateOnlyIso(todayDate)}] ${d.notes}`]
            .filter(Boolean)
            .join("\n")
        : domain.notes;

      await tx.clientDomain.update({
        where: { id: domain.id },
        data: {
          renewalDate: newRenewalDate,
          ...(!isLegacyNonBdt && effectiveCost > 0
            ? { price: toPrismaDecimal(effectiveCost), currency: "BDT" }
            : {}),
          notes: mergedNotes,
        },
      });

      await tx.recurringReminder.updateMany({
        where: { domainId: domain.id },
        data: { dueDate: newRenewalDate },
      });

      let expenseLogged = false;
      if (d.recordExpense && effectiveCost > 0) {
        await tx.transaction.create({
          data: {
            type: "EXPENSE",
            amount: toPrismaDecimal(effectiveCost),
            currency: "BDT",
            category: "domain_renewal",
            description: `Domain Renewal: ${domain.domainName} (Registrar: ${domain.registrar ?? "N/A"}) until ${formatDateOnlyIso(newRenewalDate)}${d.notes ? ` — ${d.notes}` : ""}`,
            date: todayDate,
            clientId: domain.clientId,
            recordedById: ctx.userId,
          },
        });
        expenseLogged = true;
      }

      return {
        id: domain.id,
        renewalDate: formatDateOnlyIso(newRenewalDate),
        expenseLogged,
      };
    });

    revalidatePath("/domains");
    revalidatePath("/projects");
    revalidatePath("/clients");
    revalidatePath("/reminders");
    revalidatePath("/finance/transactions");
    revalidatePath("/finance/reports");
    revalidatePath("/dashboard");
    return ok(result);
  } catch (err: unknown) {
    return handleActionError(err, "Failed to renew domain");
  }
}

export async function deleteDomain(id: string): Promise<ActionResult<{ deleted: true }>> {
  try {
    await requireModule("domain_tracker");
    if (!z.string().uuid().safeParse(id).success) return fail("Invalid domain ID.");

    await prisma.clientDomain.delete({ where: { id } });

    revalidatePath("/domains");
    revalidatePath("/projects");
    revalidatePath("/clients");
    revalidatePath("/dashboard");
    return ok({ deleted: true });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to delete domain");
  }
}
