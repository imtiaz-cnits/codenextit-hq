import { redirect } from "next/navigation";
import { listClientPortalInvoices } from "@/app/actions/invoices";
import { PortalInvoicesView } from "@/components/portal/portal-invoices-view";
import type { PdfClient } from "@/lib/pdf/types";
import { prisma } from "@/lib/prisma";
import { AuthError, requireClientPortal } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export default async function ClientPortalInvoicesPage() {
  let ctx: Awaited<ReturnType<typeof requireClientPortal>>;
  try {
    ctx = await requireClientPortal();
  } catch (err: unknown) {
    if (err instanceof AuthError && err.status === 401) {
      redirect("/login");
    }
    redirect("/login?reason=unauthorized");
  }

  const [invoicesRes, clientRecord] = await Promise.all([
    listClientPortalInvoices(),
    prisma.client.findUnique({
      where: { id: ctx.clientId },
      select: {
        name: true,
        companyName: true,
        email: true,
        phone: true,
        address: true,
        vatBin: true,
      },
    }),
  ]);

  const initialInvoices = invoicesRes.ok ? invoicesRes.data : [];
  const clientProfile: PdfClient | null = clientRecord
    ? {
        company_name: clientRecord.companyName || clientRecord.name,
        contact_person: clientRecord.name,
        email: clientRecord.email,
        phone: clientRecord.phone,
        address: clientRecord.address,
        vat_bin: clientRecord.vatBin,
      }
    : null;

  return (
    <PortalInvoicesView
      initialInvoices={initialInvoices}
      clientProfile={clientProfile}
    />
  );
}
