"use server";

import { revalidatePath } from "next/cache";
import { TicketPriority, TicketStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireClientPortal, requireModule } from "@/lib/rbac";
import {
  fail,
  formatZodError,
  handleActionError,
  ok,
  type ActionResult,
} from "./_result";

export interface TicketAttachmentDto {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
}

export interface TicketCommentDto {
  id: string;
  ticketId: string;
  authorId: string | null;
  authorName: string;
  isInternal: boolean;
  body: string;
  createdAt: string;
}

export interface TicketSummaryDto {
  id: string;
  clientId: string | null;
  clientName: string | null;
  projectId: string | null;
  projectName: string | null;
  createdById: string | null;
  createdByName: string | null;
  subject: string;
  description: string | null;
  priority: TicketPriority;
  status: TicketStatus;
  commentCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface TicketDetailDto extends TicketSummaryDto {
  comments: TicketCommentDto[];
  attachments: TicketAttachmentDto[];
}

export interface StaffTicketsPageData {
  tickets: TicketSummaryDto[];
  clients: Array<{ id: string; companyName: string }>;
  projects: Array<{ id: string; name: string; clientId: string | null }>;
  isAdmin: boolean;
}

export interface PortalTicketsPageData {
  tickets: TicketSummaryDto[];
  projects: Array<{ id: string; name: string }>;
  clientName: string;
}

const createStaffTicketSchema = z.object({
  subject: z.string().trim().min(1, "Subject is required").max(255),
  description: z.string().trim().max(5000).optional().nullable(),
  clientId: z.string().uuid().optional().nullable(),
  projectId: z.string().uuid().optional().nullable(),
  priority: z.nativeEnum(TicketPriority).default(TicketPriority.NORMAL),
  status: z.nativeEnum(TicketStatus).default(TicketStatus.OPEN),
});

const updateStaffTicketSchema = z.object({
  id: z.string().uuid("Invalid ticket ID"),
  status: z.nativeEnum(TicketStatus).optional(),
  priority: z.nativeEnum(TicketPriority).optional(),
  clientId: z.string().uuid().optional().nullable(),
  projectId: z.string().uuid().optional().nullable(),
});

const staffCommentSchema = z.object({
  ticketId: z.string().uuid("Invalid ticket ID"),
  body: z.string().trim().min(1, "Reply cannot be empty").max(5000),
  isInternal: z.boolean().default(false),
});

const createPortalTicketSchema = z.object({
  subject: z.string().trim().min(1, "Subject is required").max(255),
  description: z.string().trim().min(1, "Please describe your issue").max(5000),
  projectId: z.string().uuid().optional().nullable(),
  priority: z.nativeEnum(TicketPriority).default(TicketPriority.NORMAL),
  attachmentFileId: z.string().uuid().optional().nullable(),
});

const portalCommentSchema = z.object({
  ticketId: z.string().uuid("Invalid ticket ID"),
  body: z.string().trim().min(1, "Message cannot be empty").max(5000),
});

async function notifyStaffAdmins(title: string, body: string, link: string): Promise<void> {
  const adminRoles = await prisma.userRole.findMany({
    where: {
      role: { slug: { in: ["super_admin", "admin"] } },
      user: { isActive: true },
    },
    select: { userId: true },
  });
  const uniqueIds = Array.from(new Set(adminRoles.map((r) => r.userId)));
  if (uniqueIds.length === 0) return;

  await prisma.notification
    .createMany({
      data: uniqueIds.map((userId) => ({
        userId,
        title,
        body,
        type: "info",
        link,
      })),
    })
    .catch(() => undefined);
}

// ---------------------------------------------------------------------------
// Staff Actions
// ---------------------------------------------------------------------------

export async function listStaffTickets(): Promise<ActionResult<StaffTicketsPageData>> {
  try {
    const auth = await requireModule("support_tickets");

    const [ticketsRaw, clients, projects] = await Promise.all([
      prisma.ticket.findMany({
        include: {
          client: { select: { companyName: true } },
          project: { select: { name: true } },
          createdBy: { select: { name: true } },
          _count: { select: { comments: true } },
        },
        orderBy: [{ updatedAt: "desc" }],
      }),
      prisma.client.findMany({
        where: { status: { not: "ARCHIVED" } },
        select: { id: true, companyName: true },
        orderBy: { companyName: "asc" },
      }),
      prisma.project.findMany({
        select: { id: true, name: true, clientId: true },
        orderBy: { name: "asc" },
      }),
    ]);

    return ok({
      tickets: ticketsRaw.map((t) => ({
        id: t.id,
        clientId: t.clientId,
        clientName: t.client?.companyName ?? null,
        projectId: t.projectId,
        projectName: t.project?.name ?? null,
        createdById: t.createdById,
        createdByName: t.createdBy?.name ?? null,
        subject: t.subject,
        description: t.description,
        priority: t.priority,
        status: t.status,
        commentCount: t._count.comments,
        createdAt: t.createdAt.toISOString(),
        updatedAt: t.updatedAt.toISOString(),
      })),
      clients,
      projects,
      isAdmin: auth.access.isAdmin,
    });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to load support tickets");
  }
}

export async function getTicketDetail(
  ticketId: string
): Promise<ActionResult<TicketDetailDto>> {
  try {
    await requireModule("support_tickets");
    if (!ticketId) return fail("Ticket ID is required");

    const [ticket, attachments] = await Promise.all([
      prisma.ticket.findUnique({
        where: { id: ticketId },
        include: {
          client: { select: { companyName: true } },
          project: { select: { name: true } },
          createdBy: { select: { name: true } },
          comments: {
            include: { author: { select: { name: true } } },
            orderBy: { createdAt: "asc" },
          },
        },
      }),
      prisma.storedFile.findMany({
        where: { scope: "TICKET_ATTACHMENT", entityId: ticketId },
        select: { id: true, originalName: true, mimeType: true, sizeBytes: true },
        orderBy: { createdAt: "asc" },
      }),
    ]);

    if (!ticket) return fail("Ticket not found");

    return ok({
      id: ticket.id,
      clientId: ticket.clientId,
      clientName: ticket.client?.companyName ?? null,
      projectId: ticket.projectId,
      projectName: ticket.project?.name ?? null,
      createdById: ticket.createdById,
      createdByName: ticket.createdBy?.name ?? null,
      subject: ticket.subject,
      description: ticket.description,
      priority: ticket.priority,
      status: ticket.status,
      commentCount: ticket.comments.length,
      createdAt: ticket.createdAt.toISOString(),
      updatedAt: ticket.updatedAt.toISOString(),
      comments: ticket.comments.map((c) => ({
        id: c.id,
        ticketId: c.ticketId,
        authorId: c.authorId,
        authorName: c.author?.name ?? "System",
        isInternal: c.isInternal,
        body: c.body,
        createdAt: c.createdAt.toISOString(),
      })),
      attachments: attachments.map((a) => ({
        ...a,
        url: `/api/files/${a.id}`,
      })),
    });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to load ticket details");
  }
}

export async function createStaffTicket(
  rawInput: z.input<typeof createStaffTicketSchema>
): Promise<ActionResult<{ id: string }>> {
  try {
    const auth = await requireModule("support_tickets");
    const parsed = createStaffTicketSchema.safeParse(rawInput);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const v = parsed.data;
    const created = await prisma.ticket.create({
      data: {
        subject: v.subject,
        description: v.description || null,
        clientId: v.clientId || null,
        projectId: v.projectId || null,
        priority: v.priority,
        status: v.status,
        createdById: auth.userId,
      },
      select: { id: true },
    });

    revalidatePath("/tickets");
    revalidatePath("/portal/tickets");
    return ok(created);
  } catch (err: unknown) {
    return handleActionError(err, "Failed to create support ticket");
  }
}

export async function updateTicketStatusAndAssignment(
  rawInput: z.input<typeof updateStaffTicketSchema>
): Promise<ActionResult<{ id: string }>> {
  try {
    await requireModule("support_tickets");
    const parsed = updateStaffTicketSchema.safeParse(rawInput);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const v = parsed.data;
    await prisma.ticket.update({
      where: { id: v.id },
      data: {
        ...(v.status !== undefined ? { status: v.status } : {}),
        ...(v.priority !== undefined ? { priority: v.priority } : {}),
        ...(v.clientId !== undefined ? { clientId: v.clientId } : {}),
        ...(v.projectId !== undefined ? { projectId: v.projectId } : {}),
      },
    });

    revalidatePath("/tickets");
    revalidatePath("/portal/tickets");
    revalidatePath("/portal");
    return ok({ id: v.id });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to update ticket");
  }
}

export async function addStaffTicketComment(
  rawInput: z.input<typeof staffCommentSchema>
): Promise<ActionResult<TicketCommentDto>> {
  try {
    const auth = await requireModule("support_tickets");
    const parsed = staffCommentSchema.safeParse(rawInput);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const v = parsed.data;
    const ticket = await prisma.ticket.findUnique({
      where: { id: v.ticketId },
      select: { id: true, subject: true, clientId: true },
    });
    if (!ticket) return fail("Ticket not found");

    const comment = await prisma.ticketComment.create({
      data: {
        ticketId: ticket.id,
        authorId: auth.userId,
        body: v.body,
        isInternal: v.isInternal,
      },
      include: { author: { select: { name: true } } },
    });

    // Notify client portal users on public replies
    if (!v.isInternal && ticket.clientId) {
      const portalUsers = await prisma.user.findMany({
        where: { clientId: ticket.clientId, isActive: true },
        select: { id: true },
      });
      if (portalUsers.length > 0) {
        await prisma.notification
          .createMany({
            data: portalUsers.map((u) => ({
              userId: u.id,
              title: `Support reply: ${ticket.subject}`,
              body: v.body.slice(0, 180),
              type: "info",
              link: "/portal/tickets",
            })),
          })
          .catch(() => undefined);
      }
    }

    revalidatePath("/tickets");
    revalidatePath("/portal/tickets");
    return ok({
      id: comment.id,
      ticketId: comment.ticketId,
      authorId: comment.authorId,
      authorName: comment.author?.name ?? auth.session.user.name,
      isInternal: comment.isInternal,
      body: comment.body,
      createdAt: comment.createdAt.toISOString(),
    });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to post reply");
  }
}

export async function deleteTicket(id: string): Promise<ActionResult<{ id: string }>> {
  try {
    await requireModule("support_tickets");
    if (!id) return fail("Ticket ID is required");

    await prisma.ticket.delete({ where: { id } });
    revalidatePath("/tickets");
    revalidatePath("/portal/tickets");
    revalidatePath("/portal");
    return ok({ id });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to delete ticket");
  }
}

// ---------------------------------------------------------------------------
// Client Portal Actions (strictly scoped to session clientId)
// ---------------------------------------------------------------------------

export async function listPortalTickets(): Promise<ActionResult<PortalTicketsPageData>> {
  try {
    const auth = await requireClientPortal();

    const [client, ticketsRaw, projects] = await Promise.all([
      prisma.client.findUnique({
        where: { id: auth.clientId },
        select: { companyName: true },
      }),
      prisma.ticket.findMany({
        where: { clientId: auth.clientId },
        include: {
          project: { select: { name: true } },
          createdBy: { select: { name: true } },
          comments: {
            where: { isInternal: false },
            select: { id: true },
          },
        },
        orderBy: [{ updatedAt: "desc" }],
      }),
      prisma.project.findMany({
        where: { clientId: auth.clientId },
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      }),
    ]);

    return ok({
      clientName: client?.companyName ?? "Client",
      projects,
      tickets: ticketsRaw.map((t) => ({
        id: t.id,
        clientId: t.clientId,
        clientName: client?.companyName ?? null,
        projectId: t.projectId,
        projectName: t.project?.name ?? null,
        createdById: t.createdById,
        createdByName: t.createdBy?.name ?? null,
        subject: t.subject,
        description: t.description,
        priority: t.priority,
        status: t.status,
        commentCount: t.comments.length,
        createdAt: t.createdAt.toISOString(),
        updatedAt: t.updatedAt.toISOString(),
      })),
    });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to load your support tickets");
  }
}

export async function getPortalTicketDetail(
  ticketId: string
): Promise<ActionResult<TicketDetailDto>> {
  try {
    const auth = await requireClientPortal();
    if (!ticketId) return fail("Ticket ID is required");

    const [ticket, attachments] = await Promise.all([
      prisma.ticket.findFirst({
        where: { id: ticketId, clientId: auth.clientId },
        include: {
          client: { select: { companyName: true } },
          project: { select: { name: true } },
          createdBy: { select: { name: true } },
          comments: {
            where: { isInternal: false },
            include: { author: { select: { name: true } } },
            orderBy: { createdAt: "asc" },
          },
        },
      }),
      prisma.storedFile.findMany({
        where: { scope: "TICKET_ATTACHMENT", entityId: ticketId },
        select: { id: true, originalName: true, mimeType: true, sizeBytes: true },
        orderBy: { createdAt: "asc" },
      }),
    ]);

    if (!ticket) return fail("Ticket not found");

    return ok({
      id: ticket.id,
      clientId: ticket.clientId,
      clientName: ticket.client?.companyName ?? null,
      projectId: ticket.projectId,
      projectName: ticket.project?.name ?? null,
      createdById: ticket.createdById,
      createdByName: ticket.createdBy?.name ?? null,
      subject: ticket.subject,
      description: ticket.description,
      priority: ticket.priority,
      status: ticket.status,
      commentCount: ticket.comments.length,
      createdAt: ticket.createdAt.toISOString(),
      updatedAt: ticket.updatedAt.toISOString(),
      comments: ticket.comments.map((c) => ({
        id: c.id,
        ticketId: c.ticketId,
        authorId: c.authorId,
        authorName: c.author?.name ?? "Support Team",
        isInternal: false,
        body: c.body,
        createdAt: c.createdAt.toISOString(),
      })),
      attachments: attachments.map((a) => ({
        ...a,
        url: `/api/files/${a.id}`,
      })),
    });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to load ticket conversation");
  }
}

export async function createPortalTicket(
  rawInput: z.input<typeof createPortalTicketSchema>
): Promise<ActionResult<{ id: string }>> {
  try {
    const auth = await requireClientPortal();
    const parsed = createPortalTicketSchema.safeParse(rawInput);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const v = parsed.data;
    let verifiedProjectId: string | null = null;
    if (v.projectId) {
      const proj = await prisma.project.findFirst({
        where: { id: v.projectId, clientId: auth.clientId },
        select: { id: true },
      });
      if (!proj) return fail("Selected project does not belong to your account.");
      verifiedProjectId = proj.id;
    }

    const created = await prisma.$transaction(async (tx) => {
      const ticket = await tx.ticket.create({
        data: {
          clientId: auth.clientId,
          projectId: verifiedProjectId,
          createdById: auth.userId,
          subject: v.subject,
          description: v.description,
          priority: v.priority,
          status: TicketStatus.OPEN,
        },
        select: { id: true },
      });

      if (v.attachmentFileId) {
        const file = await tx.storedFile.findFirst({
          where: {
            id: v.attachmentFileId,
            scope: "TICKET_ATTACHMENT",
            uploadedById: auth.userId,
          },
          select: { id: true },
        });
        if (file) {
          await tx.storedFile.update({
            where: { id: file.id },
            data: { entityId: ticket.id },
          });
        }
      }

      return ticket;
    });

    await notifyStaffAdmins(
      "New Client Support Ticket",
      v.subject,
      "/tickets"
    );

    revalidatePath("/portal/tickets");
    revalidatePath("/portal");
    revalidatePath("/tickets");
    return ok(created);
  } catch (err: unknown) {
    return handleActionError(err, "Failed to submit support ticket");
  }
}

export async function addPortalTicketComment(
  rawInput: z.input<typeof portalCommentSchema>
): Promise<ActionResult<TicketCommentDto>> {
  try {
    const auth = await requireClientPortal();
    const parsed = portalCommentSchema.safeParse(rawInput);
    if (!parsed.success) return fail(formatZodError(parsed.error));

    const v = parsed.data;
    const ticket = await prisma.ticket.findFirst({
      where: { id: v.ticketId, clientId: auth.clientId },
      select: { id: true, subject: true, status: true },
    });
    if (!ticket) return fail("Ticket not found");

    const comment = await prisma.$transaction(async (tx) => {
      const created = await tx.ticketComment.create({
        data: {
          ticketId: ticket.id,
          authorId: auth.userId,
          body: v.body,
          isInternal: false,
        },
        include: { author: { select: { name: true } } },
      });

      if (ticket.status === TicketStatus.WAITING_CLIENT) {
        await tx.ticket.update({
          where: { id: ticket.id },
          data: { status: TicketStatus.OPEN },
        });
      }

      return created;
    });

    await notifyStaffAdmins(
      `Client replied on ticket: ${ticket.subject}`,
      v.body.slice(0, 180),
      "/tickets"
    );

    revalidatePath("/portal/tickets");
    revalidatePath("/tickets");
    return ok({
      id: comment.id,
      ticketId: comment.ticketId,
      authorId: comment.authorId,
      authorName: comment.author?.name ?? auth.session.user.name,
      isInternal: false,
      body: comment.body,
      createdAt: comment.createdAt.toISOString(),
    });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to post message");
  }
}
