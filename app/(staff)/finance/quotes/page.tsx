import { redirect } from "next/navigation";
import { listQuotes } from "@/app/actions/quotes";
import { QuotesView } from "@/components/finance/quotes-view";
import { prisma } from "@/lib/prisma";
import { AuthError, requireModule } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export default async function FinanceQuotesPage() {
  try {
    await requireModule("finance_quotes");
  } catch (err: unknown) {
    if (err instanceof AuthError && err.status === 401) {
      redirect("/login");
    }
    redirect("/dashboard");
  }

  const [quotesRes, clients, projects] = await Promise.all([
    listQuotes(),
    prisma.client.findMany({
      where: { status: { not: "archived" } },
      orderBy: { companyName: "asc" },
      select: { id: true, companyName: true, currency: true },
    }),
    prisma.project.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, clientId: true },
    }),
  ]);

  return (
    <QuotesView
      initialQuotes={quotesRes.ok ? quotesRes.data : []}
      clients={clients}
      projects={projects}
    />
  );
}
