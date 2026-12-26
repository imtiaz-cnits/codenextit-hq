"use server";

import { prisma } from "@/lib/prisma";
import { AuthError, getServerSession } from "@/lib/rbac";
import { fail, handleActionError, ok, type ActionResult } from "./_result";

export interface NotificationItemDto {
  id: string;
  title: string;
  body: string;
  type: string;
  link: string | null;
  read: boolean;
  createdAt: string;
}

export interface NotificationsSummaryDto {
  items: NotificationItemDto[];
  unreadCount: number;
}

export async function listMyNotifications(): Promise<ActionResult<NotificationsSummaryDto>> {
  try {
    const session = await getServerSession();
    if (!session) throw new AuthError("Unauthorized", 401);

    const [items, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where: { userId: session.user.id },
        orderBy: { createdAt: "desc" },
        take: 30,
      }),
      prisma.notification.count({
        where: { userId: session.user.id, read: false },
      }),
    ]);

    return ok({
      items: items.map((n) => ({
        id: n.id,
        title: n.title,
        body: n.body,
        type: n.type,
        link: n.link,
        read: n.read,
        createdAt: n.createdAt.toISOString(),
      })),
      unreadCount,
    });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to load notifications");
  }
}

export async function markNotificationRead(
  id: string
): Promise<ActionResult<{ id: string }>> {
  try {
    const session = await getServerSession();
    if (!session) throw new AuthError("Unauthorized", 401);
    if (!id) return fail("Notification ID is required");

    await prisma.notification.updateMany({
      where: { id, userId: session.user.id },
      data: { read: true },
    });

    return ok({ id });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to mark notification read");
  }
}

export async function markAllNotificationsRead(): Promise<ActionResult<{ count: number }>> {
  try {
    const session = await getServerSession();
    if (!session) throw new AuthError("Unauthorized", 401);

    const updated = await prisma.notification.updateMany({
      where: { userId: session.user.id, read: false },
      data: { read: true },
    });

    return ok({ count: updated.count });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to mark notifications read");
  }
}

export async function clearReadNotifications(): Promise<ActionResult<{ count: number }>> {
  try {
    const session = await getServerSession();
    if (!session) throw new AuthError("Unauthorized", 401);

    const deleted = await prisma.notification.deleteMany({
      where: { userId: session.user.id, read: true },
    });

    return ok({ count: deleted.count });
  } catch (err: unknown) {
    return handleActionError(err, "Failed to clear read notifications");
  }
}
