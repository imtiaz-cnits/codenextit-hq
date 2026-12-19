import { redirect } from "next/navigation";
import { listDomains } from "@/app/actions/domains";
import { DomainsView } from "@/components/ops/domains-view";
import { prisma } from "@/lib/prisma";
import { AuthError, requireModule } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export default async function DomainsPage() {
  try {
    await requireModule("domain_tracker");
  } catch (err: unknown) {
    if (err instanceof AuthError && err.status === 401) {
      redirect("/login");
    }
    redirect("/dashboard");
  }

  const [domainsRes, clients] = await Promise.all([
    listDomains(),
    prisma.client.findMany({
      where: { status: { not: "archived" } },
      orderBy: { companyName: "asc" },
      select: { id: true, companyName: true },
    }),
  ]);

  return (
    <DomainsView
      initialDomains={domainsRes.ok ? domainsRes.data : []}
      clients={clients}
    />
  );
}
