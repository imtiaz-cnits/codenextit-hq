import { redirect } from "next/navigation";
import { listSoftwareInstances } from "@/app/actions/licenses";
import { LicensesView } from "@/components/billing/licenses-view";
import { prisma } from "@/lib/prisma";
import { AuthError, requireModule } from "@/lib/rbac";

export const dynamic = "force-dynamic";

interface BillingLicensesPageProps {
  searchParams: Promise<{ serviceId?: string }>;
}

export default async function BillingLicensesPage({
  searchParams,
}: BillingLicensesPageProps) {
  try {
    await requireModule("billing_licenses");
  } catch (err: unknown) {
    if (err instanceof AuthError && err.status === 401) {
      redirect("/login");
    }
    redirect("/dashboard");
  }

  const [resolvedSearch, instancesRes, unlinkedServicesRaw, clientsRaw] = await Promise.all([
    searchParams,
    listSoftwareInstances(),
    prisma.clientService.findMany({
      where: {
        status: { not: "CANCELLED" },
        softwareInstance: null,
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        clientId: true,
        client: {
          select: {
            name: true,
            companyName: true,
          },
        },
      },
    }),
    prisma.client.findMany({
      orderBy: { companyName: "asc" },
      select: {
        id: true,
        name: true,
        companyName: true,
      },
    }),
  ]);

  const initialInstances = instancesRes.ok ? instancesRes.data : [];
  const unlinkedServices = unlinkedServicesRaw.map((s) => ({
    id: s.id,
    name: s.name,
    clientId: s.clientId,
    clientName: s.client.companyName || s.client.name,
  }));
  const clients = clientsRaw.map((c) => ({
    id: c.id,
    label: c.companyName || c.name,
  }));

  return (
    <LicensesView
      initialInstances={initialInstances}
      unlinkedServices={unlinkedServices}
      clients={clients}
      initialServiceFilter={resolvedSearch.serviceId?.trim() || null}
    />
  );
}
