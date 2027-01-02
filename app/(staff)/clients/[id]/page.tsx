import { notFound, redirect } from "next/navigation";
import { getClientById } from "@/app/actions/clients";
import { ClientDetailView } from "@/components/clients/client-detail-view";
import { prisma } from "@/lib/prisma";
import { AuthError, requireModule } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export default async function ClientDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  try {
    await requireModule("clients");
  } catch (err: unknown) {
    if (err instanceof AuthError && err.status === 401) {
      redirect("/login");
    }
    redirect("/dashboard");
  }

  const { id } = await params;

  const [detailRes, categoryRows] = await Promise.all([
    getClientById(id),
    prisma.client.findMany({
      select: { category: true },
    }),
  ]);

  if (!detailRes.ok) {
    notFound();
  }

  const existingCategories = categoryRows
    .map((c) => c.category)
    .filter((c): c is string => Boolean(c));

  return (
    <ClientDetailView
      initialClient={detailRes.data}
      existingCategories={existingCategories}
    />
  );
}
