"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireModule } from "@/lib/rbac";
import {
  addBillingCycle,
  addDaysToDateOnly,
  diffCalendarDays,
  formatDateOnlyIso,
  getDhakaTodayIso,
  parseIsoDateOnly,
  serializeDecimal,
  toPrismaDecimal,
} from "@/lib/billing/helpers";
import { fail, formatZodError, handleActionError, ok, type ActionResult } from "./_result";

const optionalTrimmed = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null));

const reminderInputSchema = z.object({
  name: z.string().trim().min(1, "Reminder name is required").max(191),
  category: z.string().trim().min(1, "Category is required").max(64).default("other"),
  provider: optionalTrimmed(120),
  cost: z.coerce.number().min(0).default(0),
  currency: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .refine((v) => v === "BDT", "Only BDT (৳) currency is supported.")
    .default("BDT"),
  dueDate: z.string().trim().min(8, "Due date is required"),
  dueTime: optionalTrimmed(16),
  billingCycle: z
    .enum(["weekly", "monthly", "quarterly", "half_yearly", "yearly", "one_time"])
    .default("monthly"),
  autoRenew: z.boolean().default(false),
  clientId: z.string().uuid().optional().nullable(),
  domainId: z.string().uuid().optional().nullable(),
  reminderValue: z.coerce.number().int().min(1).max(365).default(7),
  reminderUnit: z.enum(["minutes", "hours", "days"]).default("days"),
  notes: optionalTrimmed(3000),
});

const updateReminderSchema = reminderInputSchema
  .omit({ currency: true })
  .extend({
    id: z.string().uuid("Invalid reminder ID"),
    currency: z
      .string()
      .trim()
      .transform((v) => v.toUpperCase())
      .refine((v) => v === "BDT", "Only BDT (৳) currency is supported.")
      .optional(),
  });

export interface SerializedReminder {
  id: string;
  name: string;
  category: string;
  provider: string | null;
  cost: number;
  currency: string;
  dueDate: string;
  dueTime: string | null;
  daysUntilDue: number;
  billingCycle: string;
  autoRenew: boolean;
  clientId: string | null;
  clientName: string | null;
  domainId: string | null;
  domainName: string | null;
  reminderValue: number;
  reminderUnit: string;
  notes: string | null;
  createdByName: string | null;
  createdAt: string;
}

function advanceReminderDueDate(currentDue: Date, cycle: string): Date {
  const normalized = cycle.trim().toLowerCase();
  switch (normalized) {
    case "weekly":
      return addDaysToDateOnly(currentDue, 7);
    case "quarterly":
      return addBillingCycle(currentDue, "QUARTERLY");
    case "half_yearly":
      return addBillingCycle(currentDue, "HALF_YEARLY");
    case "yearly":
    case "annual":
      return addBillingCycle(currentDue, "YEARLY");
    case "one_time":
      return currentDue;
    case "monthly":
    default:
      return addBillingCycle(currentDue, "MONTHLY");
  }
}

export async function listReminders(): Promise<ActionResult<SerializedReminder[]>> {
  try {
    await requireModule("reminders_renewals");

    const todayDate = parseIsoDateOnly(getDhakaTodayIso());
    const rows = await prisma.recurringReminder.findMany({
      orderBy: [{ dueDate: "asc" }, { name: "asc" }],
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
        domain: { select: { domainName: true } },
        createdBy: { select: { name: true } },
      },
    });

    return ok(
      rows.map((r) => ({
        id: r.id,
        name: r.name,
        category: r.category,
        provider: r.provider,
        cost: serializeDecimal(r.cost),
        currency: r.currency,
        dueDate: formatDateOnlyIso(r.dueDate),
        dueTime: r.dueTime,
        daysUntilDue: diffCalendarDays(r.dueDate, todayDate),
        billingCycle: r.billingCycle,
        autoRenew: r.autoRenew,
        clientId: r.clientId,
        clientName: r.client?.companyName ?? null,
        domainId: r.domainId,
        domainName: r.domain?.domainName ?? null,
        reminderValue: r.reminderValue,
        reminderUnit: r.reminderUnit,
        notes: r.notes,
        createdByName: r.createdBy?.name ?? null,
        createdAt: r.createdAt.toISOString(),
      }))
    );
  } catch (err: unknown) {
    return handleActionError(err, "Failed to load reminders");
  }
}

export async function createReminder(
  input: z.input<typeof reminderInputSchema>
): Promise<ActionResult<{ id: string }>> {
  try {
    const ctx = await requireModule("reminders_renewals");
    const parsed = reminderInputSchema.safeParse(input);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const d = parsed.data;
    const created = await prisma.recurringReminder.create({
      data: {
        name: d.name,
        category: d.category.toLowerCase().replace(/\s+/g, "_"),
        provider: d.provider,
        cost: toPrismaDecimal(d.cost),
        ...(d.currency ? { currency: d.currency } : {}),
        dueDate: parseIsoDateOnly(d.dueDate),
        dueTime: d.dueTime,
        billingCycle: d.billingCycle,
        autoRenew: d.autoRenew,
        clientId: d.clientId ?? null,
        domainId: d.domainId ?? null,
        reminderValue: d.reminderValue,
        reminderUnit: d.reminderUnit,
        notes: d.notes,
        createdById: ctx.userId,
      },
      select: { id: true },
    });

    revalidatePath("/reminders");
    revalidatePath("/dashboard");
    return ok(created);
  } catch (err: unknown) {
    return handleActionError(err, "Failed to create reminder");
  }
}

export async function updateReminder(
  input: z.input<typeof updateReminderSchema>
): Promise<ActionResult<{ id: string }>> {
  try {
    await requireModule("reminders_renewals");
    const parsed = updateReminderSchema.safeParse(input);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const d = parsed.data;
    await prisma.recurringReminder.update({
      where: { id: d.id },
      data: {
        name: d.name,
        category: d.category.toLowerCase().replace(/\s+/g, "_"),
        provider: d.provider,
        cost: toPrismaDecimal(d.cost),
        ...(d.currency ? { currency: d.currency } : {}),
        dueDate: parseIsoDateOnly(d.dueDate),
        dueTime: d.dueTime,
        billingCycle: d.billingCycle,
        autoRenew: d.autoRenew,
        clientId: d.clientId ?? null,
        domainId: d.domainId ?? null,
        reminderValue: d.reminderValue,
        reminderUnit: d.reminderUnit,
        notes: d.notes,
      },
    });

    revalidatePath("/reminders");
    revalidatePath("/dashboard");
    return ok({ id: d.id });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to update reminder");
  }
}

export async function completeAndAdvanceReminder(
  id: string,
  options?: { recordExpense?: boolean }
): Promise<ActionResult<{ id: string; nextDueDate: string; expenseLogged: boolean }>> {
  try {
    const ctx = await requireModule("reminders_renewals");
    if (!z.string().uuid().safeParse(id).success) return fail("Invalid reminder ID.");

    const todayDate = parseIsoDateOnly(getDhakaTodayIso());
    const recordExpense = options?.recordExpense ?? true;

    const result = await prisma.$transaction(async (tx) => {
      const rem = await tx.recurringReminder.findUnique({
        where: { id },
        select: {
          id: true,
          name: true,
          category: true,
          provider: true,
          cost: true,
          currency: true,
          dueDate: true,
          billingCycle: true,
          clientId: true,
          domainId: true,
          notes: true,
        },
      });
      if (!rem) throw new Error("Reminder not found.");

      const isOneTime = rem.billingCycle.trim().toLowerCase() === "one_time";
      const alreadyCompletedOneTime =
        isOneTime && Boolean(rem.notes?.includes("[Completed "));
      if (alreadyCompletedOneTime) {
        throw new Error(
          "This one-time reminder has already been completed and cannot post a duplicate expense."
        );
      }

      const nextDue = advanceReminderDueDate(rem.dueDate, rem.billingCycle);
      const nextNotes = isOneTime
        ? [rem.notes, `[Completed ${formatDateOnlyIso(todayDate)}]`]
            .filter(Boolean)
            .join("\n")
        : rem.notes;

      await tx.recurringReminder.update({
        where: { id: rem.id },
        data: {
          dueDate: nextDue,
          ...(isOneTime ? { notes: nextNotes } : {}),
        },
      });

      if (rem.domainId && !isOneTime) {
        await tx.clientDomain.update({
          where: { id: rem.domainId },
          data: { renewalDate: nextDue },
        });
      }

      const costVal = serializeDecimal(rem.cost);
      const isBdtReminder = (rem.currency || "BDT").toUpperCase() === "BDT";
      let expenseLogged = false;
      if (recordExpense && costVal > 0 && isBdtReminder) {
        let txCategory = "other";
        if (rem.category === "utility") txCategory = "utility";
        else if (rem.category === "domain") txCategory = "domain_renewal";
        else if (["software", "vps", "hosting", "subscription"].includes(rem.category)) {
          txCategory = "software_license";
        }

        await tx.transaction.create({
          data: {
            type: "EXPENSE",
            amount: rem.cost,
            currency: "BDT",
            category: txCategory,
            description: `Paid Bill: ${rem.name}${rem.provider ? ` (${rem.provider})` : ""}${rem.notes ? ` — ${rem.notes}` : ""}`,
            date: todayDate,
            clientId: rem.clientId,
            recordedById: ctx.userId,
          },
        });
        expenseLogged = true;
      }

      return {
        id: rem.id,
        nextDueDate: formatDateOnlyIso(nextDue),
        expenseLogged,
      };
    });

    revalidatePath("/reminders");
    revalidatePath("/domains");
    revalidatePath("/finance/transactions");
    revalidatePath("/finance/reports");
    revalidatePath("/dashboard");
    return ok(result);
  } catch (err: unknown) {
    return handleActionError(err, "Failed to advance reminder");
  }
}

export async function deleteReminder(id: string): Promise<ActionResult<{ deleted: true }>> {
  try {
    await requireModule("reminders_renewals");
    if (!z.string().uuid().safeParse(id).success) return fail("Invalid reminder ID.");

    await prisma.recurringReminder.delete({ where: { id } });
    revalidatePath("/reminders");
    revalidatePath("/dashboard");
    return ok({ deleted: true });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to delete reminder");
  }
}
