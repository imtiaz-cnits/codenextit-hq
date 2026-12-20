import { redirect } from "next/navigation";
import { listDueInvoicesForStudio } from "@/app/actions/invoices";
import { InvoiceA4Studio } from "@/components/invoices/studio/invoice-a4-studio";
import type { WorkspaceBrandingInfo } from "@/lib/invoice-templates";
import { prisma } from "@/lib/prisma";
import { AuthError, requireModule } from "@/lib/rbac";

export const dynamic = "force-dynamic";

interface InvoiceStudioPageProps {
  searchParams: Promise<{ template?: string }>;
}

export default async function InvoiceStudioPage({ searchParams }: InvoiceStudioPageProps) {
  try {
    await requireModule("finance_invoices");
  } catch (err: unknown) {
    if (err instanceof AuthError && err.status === 401) {
      redirect("/login");
    }
    redirect("/dashboard");
  }

  const [resolvedSearch, dueInvoices, ws] = await Promise.all([
    searchParams,
    listDueInvoicesForStudio(),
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
    <InvoiceA4Studio
      detail={null}
      branding={branding}
      dueInvoices={dueInvoices}
      initialTemplate={resolvedSearch.template ?? null}
    />
  );
}
