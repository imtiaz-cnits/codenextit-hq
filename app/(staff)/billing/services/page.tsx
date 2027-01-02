import { redirect } from "next/navigation";
import { listClientServices } from "@/app/actions/billing-services";
import { ServicesView } from "@/components/billing/services-view";
import { prisma } from "@/lib/prisma";
import { AuthError, requireModule } from "@/lib/rbac";

export const dynamic = "force-dynamic";

interface BillingServicesPageProps {
  searchParams: Promise<{ serviceId?: string }>;
}

export default async function BillingServicesPage({
  searchParams,
}: BillingServicesPageProps) {
  try {
    await requireModule("billing_services");
  } catch (err: unknown) {
    if (err instanceof AuthError && err.status === 401) {
      redirect("/login");
    }
    redirect("/dashboard");
  }

  const [resolvedSearch, servicesRes, clients] = await Promise.all([
    searchParams,
    listClientServices(),
    prisma.client.findMany({
      orderBy: { companyName: "asc" },
      select: {
        id: true,
        name: true,
        companyName: true,
        currency: true,
      },
    }),
  ]);

  const initialServices = servicesRes.ok ? servicesRes.data : [];

  return (
    <ServicesView
      initialServices={initialServices}
      clients={clients}
      initialServiceFilter={resolvedSearch.serviceId?.trim() || null}
    />
  );
}
