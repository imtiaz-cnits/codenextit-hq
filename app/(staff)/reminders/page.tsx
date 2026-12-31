import { redirect } from "next/navigation";
import { listReminders } from "@/app/actions/reminders";
import { RemindersView } from "@/components/ops/reminders-view";
import { prisma } from "@/lib/prisma";
import { AuthError, requireModule } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export default async function RemindersPage({
  searchParams,
}: {
  searchParams: Promise<{ clientId?: string; search?: string }>;
}) {
  try {
    await requireModule("reminders_renewals");
  } catch (err: unknown) {
    if (err instanceof AuthError && err.status === 401) {
      redirect("/login");
    }
    redirect("/dashboard");
  }

  const [resolvedSearch, remindersRes, clients, domains] = await Promise.all([
    searchParams,
    listReminders(),
    prisma.client.findMany({
      orderBy: { companyName: "asc" },
      select: { id: true, companyName: true },
    }),
    prisma.clientDomain.findMany({
      orderBy: { domainName: "asc" },
      select: { id: true, domainName: true },
    }),
  ]);

  const matchedClient = resolvedSearch.clientId
    ? clients.find((c) => c.id === resolvedSearch.clientId)
    : undefined;
  const initialSearch = resolvedSearch.search?.trim() || matchedClient?.companyName || "";

  return (
    <RemindersView
      initialReminders={remindersRes.ok ? remindersRes.data : []}
      clients={clients}
      domains={domains}
      initialSearch={initialSearch}
    />
  );
}
