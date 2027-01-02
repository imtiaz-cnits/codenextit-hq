"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireModule } from "@/lib/rbac";
import { formatDateOnlyIso, serializeDecimal, toMoney } from "@/lib/billing/helpers";
import { fail, formatZodError, handleActionError, ok, type ActionResult } from "./_result";

const optionalTrimmedString = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null));

const createClientSchema = z.object({
  name: z.string().trim().min(1, "Client name is required").max(191),
  companyName: z.string().trim().min(1, "Company name is required").max(191),
  contactPerson: optionalTrimmedString(191),
  email: z
    .string()
    .trim()
    .email("Invalid email address")
    .max(191)
    .optional()
    .nullable()
    .or(z.literal(""))
    .transform((v) => (v && v.length > 0 ? v.toLowerCase() : null)),
  phone: optionalTrimmedString(50),
  whatsapp: optionalTrimmedString(50),
  address: optionalTrimmedString(2000),
  vatBin: optionalTrimmedString(100),
  website: optionalTrimmedString(255),
  industry: optionalTrimmedString(100),
  source: optionalTrimmedString(80),
  billingModel: optionalTrimmedString(80),
  category: optionalTrimmedString(80),
  currency: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .refine((v) => v === "BDT", "Only BDT (৳) currency is supported.")
    .default("BDT"),
  notes: optionalTrimmedString(5000),
});

const updateClientSchema = createClientSchema
  .omit({ currency: true })
  .partial()
  .extend({
    id: z.string().uuid("Invalid client ID"),
    currency: z
      .string()
      .trim()
      .transform((v) => v.toUpperCase())
      .refine((v) => v === "BDT", "Only BDT (৳) currency is supported.")
      .optional(),
    status: z.enum(["active", "inactive", "archived"]).optional(),
  });

const listClientsFilterSchema = z
  .object({
    search: z.string().trim().max(120).optional(),
    status: z.string().trim().max(32).optional(),
  })
  .optional();

export interface SerializedClientSummary {
  id: string;
  name: string;
  companyName: string;
  contactPerson: string | null;
  email: string | null;
  phone: string | null;
  whatsapp: string | null;
  address: string | null;
  vatBin: string | null;
  website: string | null;
  industry: string | null;
  source: string | null;
  billingModel: string | null;
  category: string | null;
  currency: string;
  ltv: number;
  status: string;
  notes: string | null;
  activeServicesCount: number;
  invoicesCount: number;
  totalInvoiced: number;
  totalPaid: number;
  totalDue: number;
  createdAt: string;
  updatedAt: string;
}

export interface SerializedClientDetail extends SerializedClientSummary {
  totals: {
    totalInvoiced: number;
    totalPaid: number;
    totalDue: number;
    pendingProofsCount: number;
  };
  services: Array<{
    id: string;
    name: string;
    serviceType: string;
    billingType: string;
    billingCycle: string | null;
    currency: string;
    amount: number;
    status: string;
    nextBillingDate: string | null;
    licenseStatus: string | null;
  }>;
  recentInvoices: Array<{
    id: string;
    invoiceNumber: string;
    title: string;
    currency: string;
    totalAmount: number;
    paidAmount: number;
    dueDate: string;
    status: string;
  }>;
  recentPayments: Array<{
    id: string;
    invoiceId: string;
    invoiceNumber: string;
    amount: number;
    currency: string;
    method: string;
    source: string;
    verificationStatus: string;
    trxId: string | null;
    paidAt: string;
  }>;
  projects: Array<{
    id: string;
    name: string;
    category: string;
    status: string;
    budget: number | null;
    currency: string;
    deadline: string | null;
  }>;
  domains: Array<{
    id: string;
    domainName: string;
    registrar: string | null;
    renewalDate: string;
    price: number | null;
    currency: string;
    autoRenew: boolean;
  }>;
  agreements: Array<{
    id: string;
    title: string;
    status: string;
    setupFee: number;
    maintenanceFee: number;
    startDate: string;
    endDate: string | null;
  }>;
  reminders: Array<{
    id: string;
    name: string;
    category: string;
    billingCycle: string;
    cost: number;
    currency: string;
    dueDate: string;
    provider: string | null;
  }>;
}

function revalidateClientDependents(clientId?: string) {
  revalidatePath("/clients");
  if (clientId) {
    revalidatePath(`/clients/${clientId}`);
  }
  revalidatePath("/dashboard");
  revalidatePath("/billing/services");
  revalidatePath("/billing/licenses");
  revalidatePath("/crm/agreements");
  revalidatePath("/domains");
  revalidatePath("/reminders");
  revalidatePath("/finance/invoices");
  revalidatePath("/finance/quotes");
  revalidatePath("/finance/transactions");
  revalidatePath("/projects");
  revalidatePath("/notes");
  revalidatePath("/vault");
  revalidatePath("/settings");
}

export async function listClients(
  rawFilters?: z.input<typeof listClientsFilterSchema>
): Promise<ActionResult<SerializedClientSummary[]>> {
  try {
    await requireModule("clients");
    const parsed = listClientsFilterSchema.safeParse(rawFilters);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const search = parsed.data?.search;
    const status = parsed.data?.status;

    const [clients, invoiceSums] = await Promise.all([
      prisma.client.findMany({
        where: {
          ...(status && status !== "all" ? { status } : {}),
          ...(search
            ? {
                OR: [
                  { name: { contains: search } },
                  { companyName: { contains: search } },
                  { email: { contains: search } },
                  { phone: { contains: search } },
                ],
              }
            : {}),
        },
        orderBy: { createdAt: "desc" },
        include: {
          _count: {
            select: {
              invoices: true,
              services: { where: { status: "ACTIVE" } },
            },
          },
        },
      }),
      prisma.invoice.groupBy({
        by: ["clientId"],
        where: { currency: "BDT", status: { not: "VOID" } },
        _sum: { totalAmount: true, paidAmount: true },
      }),
    ]);

    const financeByClient = new Map<string, { invoiced: number; paid: number; due: number }>();
    for (const row of invoiceSums) {
      const invoiced = serializeDecimal(row._sum.totalAmount);
      const paid = serializeDecimal(row._sum.paidAmount);
      financeByClient.set(row.clientId, {
        invoiced,
        paid,
        due: toMoney(Math.max(0, invoiced - paid)),
      });
    }

    const data: SerializedClientSummary[] = clients.map((c) => {
      const fin = financeByClient.get(c.id);
      return {
        id: c.id,
        name: c.name,
        companyName: c.companyName,
        contactPerson: c.contactPerson,
        email: c.email,
        phone: c.phone,
        whatsapp: c.whatsapp,
        address: c.address,
        vatBin: c.vatBin,
        website: c.website,
        industry: c.industry,
        source: c.source,
        billingModel: c.billingModel,
        category: c.category,
        currency: c.currency,
        ltv: serializeDecimal(c.ltv),
        status: c.status,
        notes: c.notes,
        activeServicesCount: c._count.services,
        invoicesCount: c._count.invoices,
        totalInvoiced: fin?.invoiced ?? 0,
        totalPaid: fin?.paid ?? 0,
        totalDue: fin?.due ?? 0,
        createdAt: c.createdAt.toISOString(),
        updatedAt: c.updatedAt.toISOString(),
      };
    });

    return ok(data);
  } catch (err: unknown) {
    return handleActionError(err, "Failed to list clients.");
  }
}

export async function getClientById(
  clientId: string
): Promise<ActionResult<SerializedClientDetail>> {
  try {
    await requireModule("clients");
    const idCheck = z.string().uuid("Invalid client ID").safeParse(clientId);
    if (!idCheck.success) return fail(formatZodError(idCheck.error));

    const [
      client,
      services,
      invoices,
      payments,
      invoiceAgg,
      pendingProofsCount,
      projects,
      domains,
      agreements,
      reminders,
    ] = await Promise.all([
      prisma.client.findUnique({
        where: { id: idCheck.data },
        include: {
          _count: {
            select: {
              invoices: true,
              services: { where: { status: "ACTIVE" } },
            },
          },
        },
      }),
      prisma.clientService.findMany({
        where: { clientId: idCheck.data },
        orderBy: { createdAt: "desc" },
        include: {
          softwareInstance: { select: { status: true } },
        },
      }),
      prisma.invoice.findMany({
        where: { clientId: idCheck.data },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          invoiceNumber: true,
          title: true,
          currency: true,
          totalAmount: true,
          paidAmount: true,
          dueDate: true,
          status: true,
        },
      }),
      prisma.payment.findMany({
        where: { clientId: idCheck.data },
        orderBy: { paidAt: "desc" },
        select: {
          id: true,
          invoiceId: true,
          amount: true,
          currency: true,
          method: true,
          source: true,
          verificationStatus: true,
          trxId: true,
          paidAt: true,
          invoice: { select: { invoiceNumber: true } },
        },
      }),
      prisma.invoice.aggregate({
        where: { clientId: idCheck.data, currency: "BDT", status: { not: "VOID" } },
        _sum: { totalAmount: true, paidAmount: true },
      }),
      prisma.payment.count({
        where: { clientId: idCheck.data, currency: "BDT", verificationStatus: "PENDING" },
      }),
      prisma.project.findMany({
        where: { clientId: idCheck.data },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          name: true,
          category: true,
          status: true,
          budget: true,
          currency: true,
          deadline: true,
        },
      }),
      prisma.clientDomain.findMany({
        where: { clientId: idCheck.data },
        orderBy: { renewalDate: "asc" },
        select: {
          id: true,
          domainName: true,
          registrar: true,
          renewalDate: true,
          price: true,
          currency: true,
          autoRenew: true,
        },
      }),
      prisma.agreement.findMany({
        where: { clientId: idCheck.data },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          title: true,
          status: true,
          setupFee: true,
          maintenanceFee: true,
          startDate: true,
          endDate: true,
        },
      }),
      prisma.recurringReminder.findMany({
        where: { clientId: idCheck.data },
        orderBy: { dueDate: "asc" },
        select: {
          id: true,
          name: true,
          category: true,
          billingCycle: true,
          cost: true,
          currency: true,
          dueDate: true,
          provider: true,
        },
      }),
    ]);

    if (!client) {
      return fail("Client not found.");
    }

    const totalInvoiced = serializeDecimal(invoiceAgg._sum.totalAmount);
    const totalPaid = serializeDecimal(invoiceAgg._sum.paidAmount);

    return ok({
      id: client.id,
      name: client.name,
      companyName: client.companyName,
      contactPerson: client.contactPerson,
      email: client.email,
      phone: client.phone,
      whatsapp: client.whatsapp,
      address: client.address,
      vatBin: client.vatBin,
      website: client.website,
      industry: client.industry,
      source: client.source,
      billingModel: client.billingModel,
      category: client.category,
      currency: client.currency,
      ltv: serializeDecimal(client.ltv),
      status: client.status,
      notes: client.notes,
      activeServicesCount: client._count.services,
      invoicesCount: client._count.invoices,
      totalInvoiced,
      totalPaid,
      totalDue: toMoney(Math.max(0, totalInvoiced - totalPaid)),
      createdAt: client.createdAt.toISOString(),
      updatedAt: client.updatedAt.toISOString(),
      totals: {
        totalInvoiced,
        totalPaid,
        totalDue: toMoney(Math.max(0, totalInvoiced - totalPaid)),
        pendingProofsCount,
      },
      services: services.map((s) => ({
        id: s.id,
        name: s.name,
        serviceType: s.serviceType,
        billingType: s.billingType,
        billingCycle: s.billingCycle,
        currency: s.currency,
        amount: serializeDecimal(s.amount),
        status: s.status,
        nextBillingDate: s.nextBillingDate ? formatDateOnlyIso(s.nextBillingDate) : null,
        licenseStatus: s.softwareInstance?.status ?? null,
      })),
      recentInvoices: invoices.map((inv) => ({
        id: inv.id,
        invoiceNumber: inv.invoiceNumber,
        title: inv.title,
        currency: inv.currency,
        totalAmount: serializeDecimal(inv.totalAmount),
        paidAmount: serializeDecimal(inv.paidAmount),
        dueDate: formatDateOnlyIso(inv.dueDate),
        status: inv.status,
      })),
      recentPayments: payments.map((p) => ({
        id: p.id,
        invoiceId: p.invoiceId,
        invoiceNumber: p.invoice.invoiceNumber,
        amount: serializeDecimal(p.amount),
        currency: p.currency,
        method: p.method,
        source: p.source,
        verificationStatus: p.verificationStatus,
        trxId: p.trxId,
        paidAt: p.paidAt.toISOString(),
      })),
      projects: projects.map((p) => ({
        id: p.id,
        name: p.name,
        category: p.category,
        status: p.status,
        budget: p.budget !== null ? serializeDecimal(p.budget) : null,
        currency: p.currency,
        deadline: p.deadline ? formatDateOnlyIso(p.deadline) : null,
      })),
      domains: domains.map((d) => ({
        id: d.id,
        domainName: d.domainName,
        registrar: d.registrar,
        renewalDate: formatDateOnlyIso(d.renewalDate),
        price: d.price !== null ? serializeDecimal(d.price) : null,
        currency: d.currency,
        autoRenew: d.autoRenew,
      })),
      agreements: agreements.map((a) => ({
        id: a.id,
        title: a.title,
        status: a.status,
        setupFee: serializeDecimal(a.setupFee),
        maintenanceFee: serializeDecimal(a.maintenanceFee),
        startDate: formatDateOnlyIso(a.startDate),
        endDate: a.endDate ? formatDateOnlyIso(a.endDate) : null,
      })),
      reminders: reminders.map((r) => ({
        id: r.id,
        name: r.name,
        category: r.category,
        billingCycle: r.billingCycle,
        cost: serializeDecimal(r.cost),
        currency: r.currency,
        dueDate: formatDateOnlyIso(r.dueDate),
        provider: r.provider,
      })),
    });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to load client details.");
  }
}

export async function createClient(
  rawInput: z.input<typeof createClientSchema>
): Promise<ActionResult<{ id: string; name: string; companyName: string }>> {
  try {
    const ctx = await requireModule("clients");
    const parsed = createClientSchema.safeParse(rawInput);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const created = await prisma.client.create({
      data: {
        ...parsed.data,
        status: "active",
        createdById: ctx.userId,
      },
      select: { id: true, name: true, companyName: true },
    });

    revalidateClientDependents(created.id);
    return ok(created);
  } catch (err: unknown) {
    return handleActionError(err, "Failed to create client.");
  }
}

export async function updateClient(
  rawInput: z.input<typeof updateClientSchema>
): Promise<ActionResult<{ id: string; name: string; companyName: string; status: string }>> {
  try {
    await requireModule("clients");
    const parsed = updateClientSchema.safeParse(rawInput);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const { id, ...patch } = parsed.data;

    const existing = await prisma.client.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) return fail("Client not found.");

    const updated = await prisma.client.update({
      where: { id },
      data: patch,
      select: { id: true, name: true, companyName: true, status: true },
    });

    revalidateClientDependents(updated.id);
    return ok(updated);
  } catch (err: unknown) {
    return handleActionError(err, "Failed to update client.");
  }
}

export async function archiveClient(
  clientId: string
): Promise<ActionResult<{ id: string; status: string }>> {
  try {
    await requireModule("clients");
    const idCheck = z.string().uuid("Invalid client ID").safeParse(clientId);
    if (!idCheck.success) return fail(formatZodError(idCheck.error));

    const existing = await prisma.client.findUnique({
      where: { id: idCheck.data },
      select: { id: true },
    });
    if (!existing) return fail("Client not found.");

    const updated = await prisma.client.update({
      where: { id: idCheck.data },
      data: { status: "archived" },
      select: { id: true, status: true },
    });

    revalidateClientDependents(updated.id);
    return ok(updated);
  } catch (err: unknown) {
    return handleActionError(err, "Failed to archive client.");
  }
}
