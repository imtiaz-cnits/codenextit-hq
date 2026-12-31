import { redirect } from "next/navigation";
import { listAgreements } from "@/app/actions/agreements";
import { AgreementsView } from "@/components/crm/agreements-view";
import { prisma } from "@/lib/prisma";
import { AuthError, requireModule } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export default async function AgreementsPage({
  searchParams,
}: {
  searchParams: Promise<{ clientId?: string }>;
}) {
  try {
    await requireModule("agreements");
  } catch (err: unknown) {
    if (err instanceof AuthError && err.status === 401) {
      redirect("/login");
    }
    redirect("/dashboard");
  }

  const [resolvedSearch, agreementsRes, clients, projects] = await Promise.all([
    searchParams,
    listAgreements(),
    prisma.client.findMany({
      orderBy: { companyName: "asc" },
      select: { id: true, companyName: true },
    }),
    prisma.project.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, clientId: true },
    }),
  ]);

  return (
    <AgreementsView
      initialAgreements={agreementsRes.ok ? agreementsRes.data : []}
      clients={clients}
      projects={projects}
      initialClientFilter={resolvedSearch.clientId || "all"}
    />
  );
}
