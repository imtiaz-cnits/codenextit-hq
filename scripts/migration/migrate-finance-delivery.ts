import {
  Prisma,
  type AgreementStatus,
  type InvoiceStatus,
  type LeadStage,
  type ProjectCategory,
  type ProjectStatus,
  type QuoteStatus,
  type TaskPriority,
  type TaskStatus,
  type TicketPriority,
  type TicketStatus,
  type TransactionType,
} from "@prisma/client";
import {
  addWarning,
  asBoolean,
  asClippedString,
  asDate,
  asDateOnly,
  asDecimal,
  asJsonValue,
  asNullableString,
  asNumber,
  asString,
  asUuid,
  fetchAllRows,
  normalizeEnum,
  recordStat,
} from "./utils";
import type { MigrationContext } from "./types";

const PROJECT_CATEGORIES: readonly ProjectCategory[] = [
  "MERN",
  "LARAVEL_PHP",
  "WORDPRESS",
  "UI_UX",
  "TECHNICAL_SEO",
  "GEO",
  "AEO",
  "SCHEMA_AUDIT",
  "OTHER",
];
const PROJECT_CATEGORY_ALIASES: Record<string, ProjectCategory> = {
  laravel: "LARAVEL_PHP",
  php: "LARAVEL_PHP",
  "laravel/php": "LARAVEL_PHP",
  "ui/ux": "UI_UX",
  uiux: "UI_UX",
  design: "UI_UX",
  seo: "TECHNICAL_SEO",
  "technical seo": "TECHNICAL_SEO",
  schema: "SCHEMA_AUDIT",
  "schema audit": "SCHEMA_AUDIT",
};

const PROJECT_STATUSES: readonly ProjectStatus[] = [
  "PLANNING",
  "ACTIVE",
  "ON_HOLD",
  "COMPLETED",
  "CANCELLED",
];
const PROJECT_STATUS_ALIASES: Record<string, ProjectStatus> = {
  in_progress: "ACTIVE",
  "in progress": "ACTIVE",
  paused: "ON_HOLD",
  "on hold": "ON_HOLD",
  canceled: "CANCELLED",
  done: "COMPLETED",
};

const TASK_STATUSES: readonly TaskStatus[] = [
  "TODO",
  "IN_PROGRESS",
  "QA_TESTING",
  "CLIENT_REVIEW",
  "DONE",
];
const TASK_STATUS_ALIASES: Record<string, TaskStatus> = {
  backlog: "TODO",
  open: "TODO",
  doing: "IN_PROGRESS",
  qa: "QA_TESTING",
  testing: "QA_TESTING",
  review: "CLIENT_REVIEW",
  completed: "DONE",
};

const TASK_PRIORITIES: readonly TaskPriority[] = ["LOW", "NORMAL", "HIGH", "CRITICAL"];
const PRIORITY_ALIASES: Record<string, TaskPriority> = {
  medium: "NORMAL",
  urgent: "CRITICAL",
};

const TICKET_PRIORITIES: readonly TicketPriority[] = ["LOW", "NORMAL", "HIGH", "CRITICAL"];
const TICKET_PRIORITY_ALIASES: Record<string, TicketPriority> = {
  medium: "NORMAL",
  urgent: "CRITICAL",
};

const TICKET_STATUSES: readonly TicketStatus[] = [
  "OPEN",
  "IN_PROGRESS",
  "WAITING_CLIENT",
  "RESOLVED",
  "CLOSED",
];
const TICKET_STATUS_ALIASES: Record<string, TicketStatus> = {
  pending: "OPEN",
  new: "OPEN",
  waiting: "WAITING_CLIENT",
  waiting_on_client: "WAITING_CLIENT",
  completed: "RESOLVED",
};

const LEAD_STAGES: readonly LeadStage[] = [
  "NEW_INQUIRY",
  "MEETING_SCHEDULED",
  "PROPOSAL_SENT",
  "NEGOTIATION",
  "WON",
  "LOST",
];
const LEAD_STAGE_ALIASES: Record<string, LeadStage> = {
  new: "NEW_INQUIRY",
  inquiry: "NEW_INQUIRY",
  meeting: "MEETING_SCHEDULED",
  proposal: "PROPOSAL_SENT",
  closed_won: "WON",
  closed_lost: "LOST",
};

const AGREEMENT_STATUSES: readonly AgreementStatus[] = [
  "DRAFT",
  "ACTIVE",
  "COMPLETED",
  "TERMINATED",
];
const AGREEMENT_STATUS_ALIASES: Record<string, AgreementStatus> = {
  signed: "ACTIVE",
  cancelled: "TERMINATED",
  canceled: "TERMINATED",
};

const QUOTE_STATUSES: readonly QuoteStatus[] = [
  "DRAFT",
  "SENT",
  "ACCEPTED",
  "REJECTED",
  "EXPIRED",
];
const QUOTE_STATUS_ALIASES: Record<string, QuoteStatus> = {
  approved: "ACCEPTED",
  declined: "REJECTED",
};

const INVOICE_STATUSES: readonly InvoiceStatus[] = [
  "DRAFT",
  "SENT",
  "PARTIAL",
  "PAID",
  "OVERDUE",
  "VOID",
];
const INVOICE_STATUS_ALIASES: Record<string, InvoiceStatus> = {
  cancelled: "VOID",
  canceled: "VOID",
  voided: "VOID",
  unpaid: "SENT",
  pending: "SENT",
  partially_paid: "PARTIAL",
};

const TRANSACTION_TYPES: readonly TransactionType[] = [
  "INCOME",
  "EXPENSE",
  "INVESTMENT",
  "FOUNDER_REPAYMENT",
];
const TRANSACTION_TYPE_ALIASES: Record<string, TransactionType> = {
  repayment: "FOUNDER_REPAYMENT",
  withdrawal: "FOUNDER_REPAYMENT",
  founder_withdrawal: "FOUNDER_REPAYMENT",
  equity: "INVESTMENT",
};

function guardFk(id: string | null, known: Set<string>): string | null {
  return id && known.has(id) ? id : null;
}

function matchFounderUserId(
  founderName: string | null,
  users: ReadonlyArray<{ id: string; name: string; email: string }>
): string | null {
  if (!founderName) return null;
  const query = founderName.trim().toLowerCase();
  if (!query) return null;

  // 1. Exact full name or email match
  for (const u of users) {
    if (u.name.toLowerCase() === query || u.email.toLowerCase() === query) {
      return u.id;
    }
  }
  // 2. First-name / token match or email local-part match
  for (const u of users) {
    const nameLower = u.name.toLowerCase();
    const localPart = u.email.toLowerCase().split("@")[0] ?? "";
    const tokens = nameLower.split(/\s+/);
    if (tokens.includes(query) || nameLower.includes(query) || localPart.includes(query)) {
      return u.id;
    }
  }
  return null;
}

/**
 * Migrates Delivery & Support tables:
 * projects (+ project_members merged), tasks, time_logs, tickets, ticket_comments.
 * Runs BEFORE finance so Agreement/Quote/Invoice `projectId` FKs resolve cleanly.
 */
export async function migrateDelivery(ctx: MigrationContext): Promise<void> {
  const [
    projectsRes,
    membersRes,
    tasksRes,
    timeLogsRes,
    ticketsRes,
    commentsRes,
  ] = await Promise.all([
    fetchAllRows(ctx.supabase, "projects", "created_at"),
    fetchAllRows(ctx.supabase, "project_members"),
    fetchAllRows(ctx.supabase, "tasks", "created_at"),
    fetchAllRows(ctx.supabase, "time_logs", "created_at"),
    fetchAllRows(ctx.supabase, "tickets", "created_at"),
    fetchAllRows(ctx.supabase, "ticket_comments", "created_at"),
  ]);

  for (const [label, res] of [
    ["projects", projectsRes],
    ["project_members", membersRes],
    ["tasks", tasksRes],
    ["time_logs", timeLogsRes],
    ["tickets", ticketsRes],
    ["ticket_comments", commentsRes],
  ] as const) {
    if (res.error) addWarning(ctx, `${label} read error: ${res.error}`);
  }

  // Group project_members by project_id so we preserve team membership in Project.teamMembers
  const membersByProject = new Map<string, string[]>();
  for (const m of membersRes.rows) {
    const projectId = asUuid(m.project_id);
    const memberId = asUuid(m.user_id ?? m.employee_id ?? m.member_id);
    if (!projectId || !memberId) continue;
    const list = membersByProject.get(projectId) ?? [];
    if (!list.includes(memberId)) list.push(memberId);
    membersByProject.set(projectId, list);
  }

  // 1. Projects
  let projUpserted = 0;
  let projSkipped = 0;
  for (const row of projectsRes.rows) {
    const id = asUuid(row.id);
    if (!id) {
      projSkipped += 1;
      continue;
    }

    const rawTeam = row.team_members;
    const fallbackMembers = membersByProject.get(id);
    const teamMembers: Prisma.InputJsonValue | typeof Prisma.DbNull =
      rawTeam !== null && rawTeam !== undefined
        ? asJsonValue(rawTeam, [])
        : fallbackMembers && fallbackMembers.length > 0
          ? fallbackMembers
          : Prisma.DbNull;

    const createdAt = asDate(row.created_at) ?? new Date();
    const updatedAt = asDate(row.updated_at) ?? createdAt;
    const payload = {
      clientId: guardFk(asUuid(row.client_id), ctx.clientIds),
      name: asClippedString(row.name ?? row.title, "Untitled Project", 191),
      description: asNullableString(row.description),
      category: normalizeEnum(
        row.category,
        PROJECT_CATEGORIES,
        "OTHER",
        PROJECT_CATEGORY_ALIASES
      ),
      status: normalizeEnum(row.status, PROJECT_STATUSES, "PLANNING", PROJECT_STATUS_ALIASES),
      budget: asDecimal(row.budget, 0),
      currency: asClippedString(row.currency, "BDT", 10).toUpperCase(),
      progress: Math.min(100, Math.max(0, Math.round(asNumber(row.progress, 0)))),
      deadline: asDateOnly(row.deadline),
      teamMembers,
    };

    if (!ctx.options.dryRun) {
      await ctx.prisma.project.upsert({
        where: { id },
        update: payload,
        create: {
          id,
          ...payload,
          createdAt,
          updatedAt,
        },
      });
    }

    ctx.projectIds.add(id);
    projUpserted += 1;
  }
  recordStat(ctx, {
    table: "projects",
    sourceRows: projectsRes.rows.length,
    upserted: projUpserted,
    skipped: projSkipped,
    note: membersRes.rows.length > 0 ? `merged ${membersRes.rows.length} project_members` : undefined,
  });

  // 2. Tasks
  let taskUpserted = 0;
  let taskSkipped = 0;
  for (const row of tasksRes.rows) {
    const id = asUuid(row.id);
    const projectId = asUuid(row.project_id);
    if (!id || !projectId || !ctx.projectIds.has(projectId)) {
      taskSkipped += 1;
      if (projectId && !ctx.projectIds.has(projectId)) {
        addWarning(ctx, `tasks ${id ?? "unknown"} orphan project_id ${projectId} skipped`);
      }
      continue;
    }

    const tags: Prisma.InputJsonValue | typeof Prisma.DbNull =
      row.tags !== null && row.tags !== undefined ? asJsonValue(row.tags, []) : Prisma.DbNull;
    const createdAt = asDate(row.created_at) ?? new Date();
    const updatedAt = asDate(row.updated_at) ?? createdAt;

    const payload = {
      projectId,
      assigneeId: guardFk(asUuid(row.assignee_id), ctx.userIds),
      title: asClippedString(row.title ?? row.name, "Untitled Task", 255),
      description: asNullableString(row.description),
      status: normalizeEnum(row.status, TASK_STATUSES, "TODO", TASK_STATUS_ALIASES),
      priority: normalizeEnum(row.priority, TASK_PRIORITIES, "NORMAL", PRIORITY_ALIASES),
      dueDate: asDateOnly(row.due_date),
      tags,
      position: Math.round(asNumber(row.position, 0)),
    };

    if (!ctx.options.dryRun) {
      await ctx.prisma.task.upsert({
        where: { id },
        update: payload,
        create: {
          id,
          ...payload,
          createdAt,
          updatedAt,
        },
      });
    }

    ctx.taskIds.add(id);
    taskUpserted += 1;
  }
  recordStat(ctx, {
    table: "tasks",
    sourceRows: tasksRes.rows.length,
    upserted: taskUpserted,
    skipped: taskSkipped,
  });

  // 3. Time Logs
  let tlUpserted = 0;
  let tlSkipped = 0;
  for (const row of timeLogsRes.rows) {
    const id = asUuid(row.id);
    const taskId = asUuid(row.task_id);
    const userId = asUuid(row.user_id ?? row.staff_id);
    if (!id || !taskId || !userId || !ctx.taskIds.has(taskId) || !ctx.userIds.has(userId)) {
      tlSkipped += 1;
      continue;
    }

    const loggedAt = asDate(row.logged_at ?? row.created_at) ?? new Date();
    const createdAt = asDate(row.created_at) ?? loggedAt;
    const payload = {
      taskId,
      userId,
      durationSeconds: Math.max(0, Math.round(asNumber(row.duration_seconds, 0))),
      description: asNullableString(row.description),
      loggedAt,
    };

    if (!ctx.options.dryRun) {
      await ctx.prisma.timeLog.upsert({
        where: { id },
        update: payload,
        create: {
          id,
          ...payload,
          createdAt,
        },
      });
    }
    tlUpserted += 1;
  }
  recordStat(ctx, {
    table: "time_logs",
    sourceRows: timeLogsRes.rows.length,
    upserted: tlUpserted,
    skipped: tlSkipped,
    note: timeLogsRes.missing ? "source table not found" : undefined,
  });

  // 4. Tickets
  let tkUpserted = 0;
  let tkSkipped = 0;
  for (const row of ticketsRes.rows) {
    const id = asUuid(row.id);
    if (!id) {
      tkSkipped += 1;
      continue;
    }
    const createdAt = asDate(row.created_at) ?? new Date();
    const updatedAt = asDate(row.updated_at) ?? createdAt;
    const payload = {
      clientId: guardFk(asUuid(row.client_id), ctx.clientIds),
      projectId: guardFk(asUuid(row.project_id), ctx.projectIds),
      createdById: guardFk(asUuid(row.created_by ?? row.user_id), ctx.userIds),
      subject: asClippedString(row.subject ?? row.title, "Support Ticket", 255),
      description: asNullableString(row.description ?? row.body),
      priority: normalizeEnum(
        row.priority,
        TICKET_PRIORITIES,
        "NORMAL",
        TICKET_PRIORITY_ALIASES
      ),
      status: normalizeEnum(row.status, TICKET_STATUSES, "OPEN", TICKET_STATUS_ALIASES),
    };

    if (!ctx.options.dryRun) {
      await ctx.prisma.ticket.upsert({
        where: { id },
        update: payload,
        create: {
          id,
          ...payload,
          createdAt,
          updatedAt,
        },
      });
    }

    ctx.ticketIds.add(id);
    tkUpserted += 1;
  }
  recordStat(ctx, {
    table: "tickets",
    sourceRows: ticketsRes.rows.length,
    upserted: tkUpserted,
    skipped: tkSkipped,
    note: ticketsRes.missing ? "source table not found" : undefined,
  });

  // 5. Ticket Comments
  let tcUpserted = 0;
  let tcSkipped = 0;
  for (const row of commentsRes.rows) {
    const id = asUuid(row.id);
    const ticketId = asUuid(row.ticket_id);
    if (!id || !ticketId || !ctx.ticketIds.has(ticketId)) {
      tcSkipped += 1;
      continue;
    }

    const payload = {
      ticketId,
      authorId: guardFk(asUuid(row.author_id ?? row.user_id), ctx.userIds),
      body: asString(row.body ?? row.content ?? row.message, ""),
      isInternal: asBoolean(row.is_internal, false),
    };

    if (!ctx.options.dryRun) {
      await ctx.prisma.ticketComment.upsert({
        where: { id },
        update: payload,
        create: {
          id,
          ...payload,
          createdAt: asDate(row.created_at) ?? new Date(),
        },
      });
    }
    tcUpserted += 1;
  }
  recordStat(ctx, {
    table: "ticket_comments",
    sourceRows: commentsRes.rows.length,
    upserted: tcUpserted,
    skipped: tcSkipped,
    note: commentsRes.missing ? "source table not found" : undefined,
  });
}

/**
 * Migrates CRM & Finance tables:
 * leads, agreements, quotes, quote_items, invoices, invoice_items, transactions.
 * Explicitly skips deprecated tables (expense_entries, income_entries, investments).
 */
export async function migrateFinance(ctx: MigrationContext): Promise<void> {
  const [
    leadsRes,
    agreementsRes,
    quotesRes,
    quoteItemsRes,
    invoicesRes,
    invoiceItemsRes,
    transactionsRes,
    existingQuotes,
    existingInvoices,
  ] = await Promise.all([
    fetchAllRows(ctx.supabase, "leads", "created_at"),
    fetchAllRows(ctx.supabase, "agreements", "created_at"),
    fetchAllRows(ctx.supabase, "quotes", "created_at"),
    fetchAllRows(ctx.supabase, "quote_items"),
    fetchAllRows(ctx.supabase, "invoices", "created_at"),
    fetchAllRows(ctx.supabase, "invoice_items"),
    fetchAllRows(ctx.supabase, "transactions", "date"),
    ctx.prisma.quote.findMany({ select: { id: true, number: true } }),
    ctx.prisma.invoice.findMany({ select: { id: true, invoiceNumber: true } }),
  ]);

  for (const [label, res] of [
    ["leads", leadsRes],
    ["agreements", agreementsRes],
    ["quotes", quotesRes],
    ["quote_items", quoteItemsRes],
    ["invoices", invoicesRes],
    ["invoice_items", invoiceItemsRes],
    ["transactions", transactionsRes],
  ] as const) {
    if (res.error) addWarning(ctx, `${label} read error: ${res.error}`);
  }

  const quoteNumberOwner = new Map<string, string>();
  for (const q of existingQuotes) quoteNumberOwner.set(q.number, q.id);

  const invoiceNumberOwner = new Map<string, string>();
  for (const inv of existingInvoices) invoiceNumberOwner.set(inv.invoiceNumber, inv.id);

  // 1. Leads
  let leadUpserted = 0;
  let leadSkipped = 0;
  for (const row of leadsRes.rows) {
    const id = asUuid(row.id);
    if (!id) {
      leadSkipped += 1;
      continue;
    }

    const title = asClippedString(row.title ?? row.company_name, "Untitled Lead", 191);
    const companyName = asClippedString(row.company_name ?? title, title, 191);
    const createdAt = asDate(row.created_at) ?? new Date();
    const updatedAt = asDate(row.updated_at) ?? createdAt;

    const payload = {
      title,
      companyName,
      contactPerson: asNullableString(row.contact_person, 191),
      email: asNullableString(row.email, 191),
      phone: asNullableString(row.phone, 64),
      source: asNullableString(row.source, 80),
      stage: normalizeEnum(row.stage, LEAD_STAGES, "NEW_INQUIRY", LEAD_STAGE_ALIASES),
      estimatedValue: asDecimal(row.estimated_value ?? row.value, 0),
      currency: asClippedString(row.currency, "BDT", 10).toUpperCase(),
      position: Math.round(asNumber(row.position, 0)),
      notes: asNullableString(row.notes),
    };

    if (!ctx.options.dryRun) {
      await ctx.prisma.lead.upsert({
        where: { id },
        update: payload,
        create: {
          id,
          ...payload,
          createdAt,
          updatedAt,
        },
      });
    }
    leadUpserted += 1;
  }
  recordStat(ctx, {
    table: "leads",
    sourceRows: leadsRes.rows.length,
    upserted: leadUpserted,
    skipped: leadSkipped,
  });

  // 2. Agreements
  let agrUpserted = 0;
  let agrSkipped = 0;
  for (const row of agreementsRes.rows) {
    const id = asUuid(row.id);
    const clientId = asUuid(row.client_id);
    if (!id || !clientId || !ctx.clientIds.has(clientId)) {
      agrSkipped += 1;
      if (clientId && !ctx.clientIds.has(clientId)) {
        addWarning(ctx, `agreements ${id ?? "unknown"} orphan client_id ${clientId} skipped`);
      }
      continue;
    }

    const startDate =
      asDateOnly(row.start_date ?? row.created_at) ?? new Date("2025-01-01T00:00:00.000Z");
    const createdAt = asDate(row.created_at) ?? startDate;
    const updatedAt = asDate(row.updated_at) ?? createdAt;

    const payload = {
      clientId,
      projectId: guardFk(asUuid(row.project_id), ctx.projectIds),
      title: asClippedString(row.title, "Client Agreement", 191),
      status: normalizeEnum(row.status, AGREEMENT_STATUSES, "DRAFT", AGREEMENT_STATUS_ALIASES),
      setupFee: asDecimal(row.setup_fee, 0),
      advancePercentage: asDecimal(row.advance_percentage, 0),
      maintenanceFee: asDecimal(row.maintenance_fee, 0),
      maintenanceBillingDay: Math.min(
        31,
        Math.max(1, Math.round(asNumber(row.maintenance_billing_day, 1)))
      ),
      customInstallments: asJsonValue(row.custom_installments, []),
      startDate,
      endDate: asDateOnly(row.end_date),
    };

    if (!ctx.options.dryRun) {
      await ctx.prisma.agreement.upsert({
        where: { id },
        update: payload,
        create: {
          id,
          ...payload,
          createdAt,
          updatedAt,
        },
      });
    }

    ctx.agreementIds.add(id);
    agrUpserted += 1;
  }
  recordStat(ctx, {
    table: "agreements",
    sourceRows: agreementsRes.rows.length,
    upserted: agrUpserted,
    skipped: agrSkipped,
  });

  // 3. Quotes
  let qtUpserted = 0;
  let qtSkipped = 0;
  for (const row of quotesRes.rows) {
    const id = asUuid(row.id);
    if (!id) {
      qtSkipped += 1;
      continue;
    }

    let number = asClippedString(row.number ?? row.quote_number, `QT-${id.slice(0, 8).toUpperCase()}`, 64);
    const existingOwner = quoteNumberOwner.get(number);
    if (existingOwner && existingOwner !== id) {
      const disambiguated = `${number.slice(0, 56)}-${id.slice(0, 6)}`;
      addWarning(ctx, `quotes ${id} duplicate number "${number}" renamed to "${disambiguated}"`);
      number = disambiguated;
    }
    quoteNumberOwner.set(number, id);

    const issuedAt = asDateOnly(row.issued_at ?? row.issue_date ?? row.created_at) ?? new Date();
    const createdAt = asDate(row.created_at) ?? issuedAt;
    const updatedAt = asDate(row.updated_at) ?? createdAt;

    const payload = {
      number,
      clientId: guardFk(asUuid(row.client_id), ctx.clientIds),
      projectId: guardFk(asUuid(row.project_id), ctx.projectIds),
      title: asClippedString(row.title, number, 191),
      currency: asClippedString(row.currency, "BDT", 10).toUpperCase(),
      subtotal: asDecimal(row.subtotal ?? row.total, 0),
      taxRate: asDecimal(row.tax_rate, 0),
      taxAmount: asDecimal(row.tax_amount ?? row.tax, 0),
      totalAmount: asDecimal(row.total_amount ?? row.total, 0),
      status: normalizeEnum(row.status, QUOTE_STATUSES, "DRAFT", QUOTE_STATUS_ALIASES),
      issuedAt,
      validUntil: asDateOnly(row.valid_until),
      notes: asNullableString(row.notes),
      createdById: guardFk(asUuid(row.created_by), ctx.userIds),
    };

    if (!ctx.options.dryRun) {
      await ctx.prisma.quote.upsert({
        where: { id },
        update: payload,
        create: {
          id,
          ...payload,
          createdAt,
          updatedAt,
        },
      });
    }

    ctx.quoteIds.add(id);
    qtUpserted += 1;
  }
  recordStat(ctx, {
    table: "quotes",
    sourceRows: quotesRes.rows.length,
    upserted: qtUpserted,
    skipped: qtSkipped,
  });

  // 4. Quote Items
  let qiUpserted = 0;
  let qiSkipped = 0;
  for (const row of quoteItemsRes.rows) {
    const id = asUuid(row.id);
    const quoteId = asUuid(row.quote_id);
    if (!id || !quoteId || !ctx.quoteIds.has(quoteId)) {
      qiSkipped += 1;
      continue;
    }

    const qty = asNumber(row.quantity, 1);
    const unitPrice = asNumber(row.unit_price, 0);
    const lineTotal =
      row.amount !== null && row.amount !== undefined
        ? asDecimal(row.amount)
        : row.line_total !== null && row.line_total !== undefined
          ? asDecimal(row.line_total)
          : asDecimal(qty * unitPrice);

    const payload = {
      quoteId,
      description: asClippedString(row.description, "Line Item", 255),
      quantity: asDecimal(qty, 1),
      unitPrice: asDecimal(unitPrice, 0),
      lineTotal,
      position: Math.round(asNumber(row.position, 0)),
    };

    if (!ctx.options.dryRun) {
      await ctx.prisma.quoteItem.upsert({
        where: { id },
        update: payload,
        create: {
          id,
          ...payload,
          createdAt: asDate(row.created_at) ?? new Date(),
        },
      });
    }
    qiUpserted += 1;
  }
  recordStat(ctx, {
    table: "quote_items",
    sourceRows: quoteItemsRes.rows.length,
    upserted: qiUpserted,
    skipped: qiSkipped,
  });

  // 5. Invoices (normalize enum; set paidAmount = totalAmount when PAID)
  let invUpserted = 0;
  let invSkipped = 0;
  for (const row of invoicesRes.rows) {
    const id = asUuid(row.id);
    const clientId = asUuid(row.client_id);
    if (!id || !clientId || !ctx.clientIds.has(clientId)) {
      invSkipped += 1;
      if (clientId && !ctx.clientIds.has(clientId)) {
        addWarning(ctx, `invoices ${id ?? "unknown"} orphan client_id ${clientId} skipped`);
      } else if (id && !clientId) {
        addWarning(ctx, `invoices ${id} has null client_id (required in v2); skipped`);
      }
      continue;
    }

    let invoiceNumber = asClippedString(
      row.invoice_number ?? row.number,
      `INV-${id.slice(0, 8).toUpperCase()}`,
      64
    );
    const existingOwner = invoiceNumberOwner.get(invoiceNumber);
    if (existingOwner && existingOwner !== id) {
      const disambiguated = `${invoiceNumber.slice(0, 56)}-${id.slice(0, 6)}`;
      addWarning(
        ctx,
        `invoices ${id} duplicate number "${invoiceNumber}" renamed to "${disambiguated}"`
      );
      invoiceNumber = disambiguated;
    }
    invoiceNumberOwner.set(invoiceNumber, id);

    const status = normalizeEnum(row.status, INVOICE_STATUSES, "DRAFT", INVOICE_STATUS_ALIASES);
    const totalNum = asNumber(row.total_amount ?? row.total, 0);
    const rawPaidNum = asNumber(row.paid_amount, 0);
    const effectivePaidNum = status === "PAID" ? Math.max(rawPaidNum, totalNum) : rawPaidNum;

    const issueDate = asDateOnly(row.issued_at ?? row.issue_date ?? row.created_at) ?? new Date();
    const dueDate = asDateOnly(row.due_at ?? row.due_date) ?? issueDate;
    const createdAt = asDate(row.created_at) ?? issueDate;
    const updatedAt = asDate(row.updated_at) ?? createdAt;
    const paidAt = asDate(row.paid_at) ?? (status === "PAID" ? updatedAt : null);

    const payload = {
      invoiceNumber,
      clientId,
      projectId: guardFk(asUuid(row.project_id), ctx.projectIds),
      quoteId: guardFk(asUuid(row.quote_id), ctx.quoteIds),
      agreementId: guardFk(asUuid(row.agreement_id), ctx.agreementIds),
      title: asClippedString(row.title, invoiceNumber, 191),
      currency: asClippedString(row.currency, "BDT", 10).toUpperCase(),
      subtotal:
        row.subtotal !== null && row.subtotal !== undefined
          ? asDecimal(row.subtotal)
          : asDecimal(totalNum),
      discount: asDecimal(row.discount, 0),
      taxRate: asDecimal(row.tax_rate, 0),
      tax: asDecimal(row.tax_amount ?? row.tax, 0),
      totalAmount: asDecimal(totalNum),
      paidAmount: asDecimal(effectivePaidNum),
      issueDate,
      dueDate,
      paidAt,
      status,
      notes: asNullableString(row.notes),
      createdById: guardFk(asUuid(row.created_by), ctx.userIds),
    };

    if (!ctx.options.dryRun) {
      await ctx.prisma.invoice.upsert({
        where: { id },
        update: payload,
        create: {
          id,
          ...payload,
          createdAt,
          updatedAt,
        },
      });
    }

    ctx.invoiceIds.add(id);
    invUpserted += 1;
  }
  recordStat(ctx, {
    table: "invoices",
    sourceRows: invoicesRes.rows.length,
    upserted: invUpserted,
    skipped: invSkipped,
  });

  // 6. Invoice Items
  let iiUpserted = 0;
  let iiSkipped = 0;
  for (const row of invoiceItemsRes.rows) {
    const id = asUuid(row.id);
    const invoiceId = asUuid(row.invoice_id);
    if (!id || !invoiceId || !ctx.invoiceIds.has(invoiceId)) {
      iiSkipped += 1;
      continue;
    }

    const qty = asNumber(row.quantity, 1);
    const unitPrice = asNumber(row.unit_price, 0);
    const lineTotal =
      row.amount !== null && row.amount !== undefined
        ? asDecimal(row.amount)
        : row.line_total !== null && row.line_total !== undefined
          ? asDecimal(row.line_total)
          : asDecimal(qty * unitPrice);

    const payload = {
      invoiceId,
      description: asClippedString(row.description, "Invoice Item", 255),
      quantity: asDecimal(qty, 1),
      unitPrice: asDecimal(unitPrice, 0),
      lineTotal,
      position: Math.round(asNumber(row.position, 0)),
    };

    if (!ctx.options.dryRun) {
      await ctx.prisma.invoiceItem.upsert({
        where: { id },
        update: payload,
        create: {
          id,
          ...payload,
        },
      });
    }
    iiUpserted += 1;
  }
  recordStat(ctx, {
    table: "invoice_items",
    sourceRows: invoiceItemsRes.rows.length,
    upserted: iiUpserted,
    skipped: iiSkipped,
  });

  // 7. Transactions (dynamic founder_name -> founderUserId lookup)
  let txUpserted = 0;
  let txSkipped = 0;
  let founderMatched = 0;
  const unmatchedFounders = new Set<string>();

  for (const row of transactionsRes.rows) {
    const id = asUuid(row.id);
    if (!id) {
      txSkipped += 1;
      continue;
    }

    let founderUserId = guardFk(asUuid(row.founder_user_id), ctx.userIds);
    const legacyFounderName = asNullableString(row.founder_name);
    if (!founderUserId && legacyFounderName) {
      founderUserId = matchFounderUserId(legacyFounderName, ctx.userLookup);
      if (founderUserId) {
        founderMatched += 1;
      } else {
        unmatchedFounders.add(legacyFounderName);
      }
    }

    const date = asDateOnly(row.date ?? row.created_at) ?? new Date();
    const createdAt = asDate(row.created_at) ?? date;
    const updatedAt = asDate(row.updated_at) ?? createdAt;

    const payload = {
      type: normalizeEnum(row.type, TRANSACTION_TYPES, "EXPENSE", TRANSACTION_TYPE_ALIASES),
      amount: asDecimal(row.amount, 0),
      currency: asClippedString(row.currency, "BDT", 10).toUpperCase(),
      category: asClippedString(row.category, "general", 80),
      description: asNullableString(row.description),
      date,
      clientId: guardFk(asUuid(row.client_id), ctx.clientIds),
      invoiceId: guardFk(asUuid(row.invoice_id), ctx.invoiceIds),
      employeeId: guardFk(asUuid(row.employee_id), ctx.employeeIds),
      founderUserId,
      recordedById: guardFk(asUuid(row.recorded_by ?? row.created_by), ctx.userIds),
    };

    if (!ctx.options.dryRun) {
      await ctx.prisma.transaction.upsert({
        where: { id },
        update: payload,
        create: {
          id,
          ...payload,
          createdAt,
          updatedAt,
        },
      });
    }
    txUpserted += 1;
  }

  if (unmatchedFounders.size > 0) {
    addWarning(
      ctx,
      `transactions: legacy founder_name value(s) could not be matched to a User (${Array.from(unmatchedFounders).join(", ")}); saved with founderUserId = null.`
    );
  }

  recordStat(ctx, {
    table: "transactions",
    sourceRows: transactionsRes.rows.length,
    upserted: txUpserted,
    skipped: txSkipped,
    note: founderMatched > 0 ? `matched ${founderMatched} founder_name -> User FK` : undefined,
  });
}
