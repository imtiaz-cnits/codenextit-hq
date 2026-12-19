import { redirect } from "next/navigation";
import { listSoftwareInstances } from "@/app/actions/licenses";
import { LicensesView } from "@/components/billing/licenses-view";
import { prisma } from "@/lib/prisma";
import { AuthError, requireModule } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export default async function BillingLicensesPage() {
  try {
    await requireModule("billing_licenses");
  } catch (err: unknown) {
    if (err instanceof AuthError && err.status === 401) {
      redirect("/login");
    }
    redirect("/dashboard");
  }

  const [instancesRes, unlinkedServicesRaw] = await Promise.all([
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
        client: {
          select: {
            name: true,
            companyName: true,
          },
        },
      },
    }),
  ]);

  const initialInstances = instancesRes.ok ? instancesRes.data : [];
  const unlinkedServices = unlinkedServicesRaw.map((s) => ({
    id: s.id,
    name: s.name,
    clientName: s.client.companyName || s.client.name,
  }));

  return (
    <LicensesView
      initialInstances={initialInstances}
      unlinkedServices={unlinkedServices}
    />
  );
}
