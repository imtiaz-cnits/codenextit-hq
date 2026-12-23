import { NextRequest, NextResponse } from "next/server";
import { TicketPriority, TicketStatus } from "@prisma/client";
import { z } from "zod";
import { hmacSha256Hex, timingSafeStringEqual } from "@/lib/billing/helpers";
import { prisma } from "@/lib/prisma";

const PayloadSchema = z.object({
  subject: z.string().trim().min(1).max(255),
  description: z.string().max(5000).optional(),
  priority: z.enum(["low", "normal", "high", "critical"]).optional(),
  client_email: z.string().email().max(255).optional(),
  client_id: z.string().uuid().optional(),
  source: z.string().max(64).optional(),
  idempotency_key: z.string().min(8).max(128).optional(),
});

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, X-Webhook-Signature, X-Webhook-Secret, X-Idempotency-Key",
};

function mapPriority(raw: "low" | "normal" | "high" | "critical" | undefined): TicketPriority {
  switch (raw) {
    case "low":
      return TicketPriority.LOW;
    case "high":
      return TicketPriority.HIGH;
    case "critical":
      return TicketPriority.CRITICAL;
    case "normal":
    default:
      return TicketPriority.NORMAL;
  }
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(request: NextRequest) {
  try {
    const settings = await prisma.workspaceSetting.findUnique({
      where: { singletonKey: "default" },
      select: { ticketWebhookEnabled: true, ticketWebhookSecret: true },
    });

    if (!settings || !settings.ticketWebhookSecret) {
      return NextResponse.json(
        { error: "Ticket webhook is not configured" },
        { status: 503, headers: CORS_HEADERS }
      );
    }

    if (!settings.ticketWebhookEnabled) {
      return NextResponse.json(
        { error: "Ticket webhook is currently disabled" },
        { status: 403, headers: CORS_HEADERS }
      );
    }

    const rawBody = await request.text();
    const sigHeader = request.headers.get("x-webhook-signature");
    const secretHeader = request.headers.get("x-webhook-secret");

    let authed = false;
    if (sigHeader) {
      const expected = hmacSha256Hex(settings.ticketWebhookSecret, rawBody);
      authed = timingSafeStringEqual(sigHeader.replace(/^sha256=/i, "").trim(), expected);
    } else if (secretHeader) {
      authed = timingSafeStringEqual(secretHeader.trim(), settings.ticketWebhookSecret);
    }

    if (!authed) {
      return NextResponse.json(
        { error: "Invalid webhook signature or secret" },
        { status: 401, headers: CORS_HEADERS }
      );
    }

    let json: unknown;
    try {
      json = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: "Invalid JSON" }, { status: 400, headers: CORS_HEADERS });
    }

    const parsed = PayloadSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid payload", issues: parsed.error.issues },
        { status: 400, headers: CORS_HEADERS }
      );
    }
    const p = parsed.data;

    const idempotencyKey =
      request.headers.get("x-idempotency-key")?.trim() || p.idempotency_key || null;
    if (idempotencyKey) {
      const tag = `[idem:${idempotencyKey}]`;
      const existing = await prisma.ticket.findFirst({
        where: { description: { contains: tag } },
        select: { id: true },
      });
      if (existing) {
        return NextResponse.json(
          { ok: true, ticket_id: existing.id, deduped: true },
          { status: 200, headers: CORS_HEADERS }
        );
      }
    }

    let clientId: string | null = p.client_id ?? null;
    if (clientId) {
      const validClient = await prisma.client.findUnique({
        where: { id: clientId },
        select: { id: true },
      });
      if (!validClient) clientId = null;
    } else if (p.client_email) {
      const matched = await prisma.client.findFirst({
        where: { email: p.client_email },
        select: { id: true },
      });
      clientId = matched?.id ?? null;
    }

    const description =
      [
        p.description ?? "",
        p.source ? `\n\n— Submitted via ${p.source}` : "",
        p.client_email && !clientId ? `\nReporter email: ${p.client_email}` : "",
        idempotencyKey ? `\n[idem:${idempotencyKey}]` : "",
      ]
        .join("")
        .trim() || null;

    const [ticket, adminRoles] = await Promise.all([
      prisma.ticket.create({
        data: {
          subject: p.subject,
          description,
          clientId,
          priority: mapPriority(p.priority),
          status: TicketStatus.OPEN,
        },
        select: { id: true },
      }),
      prisma.userRole.findMany({
        where: {
          role: { slug: { in: ["super_admin", "admin"] } },
          user: { isActive: true },
        },
        select: { userId: true },
      }),
    ]);

    const adminIds = Array.from(new Set(adminRoles.map((r) => r.userId)));
    if (adminIds.length > 0) {
      await prisma.notification
        .createMany({
          data: adminIds.map((userId) => ({
            userId,
            title: "Inbound Support Ticket",
            body: p.subject,
            type: "info",
            link: "/dashboard",
          })),
        })
        .catch(() => undefined);
    }

    return NextResponse.json(
      { ok: true, ticket_id: ticket.id },
      { status: 201, headers: CORS_HEADERS }
    );
  } catch (err: unknown) {
    console.error("POST /api/public/tickets error:", err);
    return NextResponse.json(
      { error: "Failed to process inbound ticket" },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}
