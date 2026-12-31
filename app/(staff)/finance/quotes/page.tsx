import { redirect } from "next/navigation";
import { listQuotes } from "@/app/actions/quotes";
import { QuotesView } from "@/components/finance/quotes-view";
import type { WorkspaceBrandingInfo } from "@/lib/invoice-templates";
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

  const [quotesRes, clients, projects, ws] = await Promise.all([
    listQuotes(),
    prisma.client.findMany({
      orderBy: { companyName: "asc" },
      select: { id: true, companyName: true, currency: true },
    }),
    prisma.project.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, clientId: true },
    }),
    prisma.workspaceSetting.findUnique({
      where: { singletonKey: "default" },
      select: {
        companyName: true,
        tagline: true,
        website: true,
        email: true,
        phone: true,
        address: true,
        logoUrl: true,
      },
    }),
  ]);

  const branding: WorkspaceBrandingInfo = {
    companyName: ws?.companyName || "CodeNext IT",
    tagline: ws?.tagline?.trim() || "Open New Door of Possibilities",
    website: ws?.website?.trim() || "www.codenextit.com",
    email: ws?.email?.trim() || "codenextit@gmail.com",
    phone: ws?.phone?.trim() || "+880 1788 428 280 , +880 1300 793 313",
    address:
      ws?.address?.trim() || "4th Floor, Hazi Akbar Ali Super Market, A. Hamid Rd, Pabna",
    logoUrl: ws?.logoUrl || null,
  };

  return (
    <QuotesView
      initialQuotes={quotesRes.ok ? quotesRes.data : []}
      clients={clients}
      projects={projects}
      branding={branding}
    />
  );
}
