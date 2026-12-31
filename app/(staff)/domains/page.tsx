import { redirect } from "next/navigation";
import { listDomains } from "@/app/actions/domains";
import { DomainsView } from "@/components/ops/domains-view";
import { prisma } from "@/lib/prisma";
import { AuthError, requireModule } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export default async function DomainsPage({
  searchParams,
}: {
  searchParams: Promise<{ domain?: string; clientId?: string }>;
}) {
  try {
    await requireModule("domain_tracker");
  } catch (err: unknown) {
    if (err instanceof AuthError && err.status === 401) {
      redirect("/login");
    }
    redirect("/dashboard");
  }

  const [resolvedSearch, domainsRes, clients, projects] = await Promise.all([
    searchParams,
    listDomains(),
    prisma.client.findMany({
      orderBy: { companyName: "asc" },
      select: { id: true, companyName: true },
    }),
    prisma.project.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, clientId: true },
    }),
  ]);

  const initialDomain = resolvedSearch.domain?.trim() || "";
  const matchedClient = resolvedSearch.clientId
    ? clients.find((c) => c.id === resolvedSearch.clientId)
    : undefined;
  const initialSearch = initialDomain || matchedClient?.companyName || "";

  return (
    <DomainsView
      initialDomains={domainsRes.ok ? domainsRes.data : []}
      clients={clients}
      projects={projects}
      initialSearch={initialSearch}
      highlightDomain={initialDomain || undefined}
    />
  );
}
