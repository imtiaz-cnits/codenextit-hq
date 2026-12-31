import Link from "next/link";
import { notFound } from "next/navigation";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  Globe,
  Receipt,
  ShieldCheck,
  ShieldX,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { CodeNextInvoiceLogo } from "@/components/invoices/studio/codenext-logo";
import { formatCurrency, formatDate } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function statusMeta(status: string) {
  switch (status) {
    case "PAID":
      return {
        label: "PAID & VERIFIED",
        icon: CheckCircle2,
        className:
          "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30",
        ringClass: "from-emerald-500/15 via-emerald-500/5 to-transparent border-emerald-500/25",
        accentText: "text-emerald-600 dark:text-emerald-400",
      };
    case "PARTIAL":
      return {
        label: "PARTIALLY PAID",
        icon: Clock,
        className: "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30",
        ringClass: "from-amber-500/15 via-amber-500/5 to-transparent border-amber-500/25",
        accentText: "text-amber-600 dark:text-amber-400",
      };
    case "OVERDUE":
      return {
        label: "OVERDUE",
        icon: AlertTriangle,
        className: "bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30",
        ringClass: "from-rose-500/15 via-rose-500/5 to-transparent border-rose-500/25",
        accentText: "text-rose-600 dark:text-rose-400",
      };
    case "VOID":
      return {
        label: "VOID / CANCELLED",
        icon: ShieldX,
        className: "bg-muted text-muted-foreground border-border",
        ringClass: "from-muted/60 via-muted/20 to-transparent border-border",
        accentText: "text-muted-foreground",
      };
    default:
      return {
        label: status,
        icon: Receipt,
        className: "bg-blue-500/15 text-blue-700 dark:text-blue-400 border-blue-500/30",
        ringClass: "from-primary/15 via-primary/5 to-transparent border-primary/20",
        accentText: "text-primary",
      };
  }
}

export default async function VerifyInvoicePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const isUuid = UUID_REGEX.test(id);
  const [invoice, branding] = await Promise.all([
    isUuid
      ? prisma.invoice.findUnique({
          where: { id },
          select: {
            id: true,
            invoiceNumber: true,
            title: true,
            currency: true,
            totalAmount: true,
            paidAmount: true,
            issueDate: true,
            dueDate: true,
            paidAt: true,
            status: true,
            client: {
              select: {
                companyName: true,
                name: true,
              },
            },
            service: {
              select: {
                name: true,
              },
            },
            payments: {
              where: { verificationStatus: "VERIFIED" },
              orderBy: { paidAt: "desc" },
              take: 5,
              select: {
                id: true,
                amount: true,
                currency: true,
                method: true,
                paidAt: true,
                trxId: true,
              },
            },
          },
        })
      : Promise.resolve(null),
    prisma.workspaceSetting.findUnique({
      where: { singletonKey: "default" },
      select: {
        companyName: true,
        website: true,
        email: true,
        phone: true,
      },
    }),
  ]);

  const companyName = branding?.companyName || "CodeNext IT";
  const website = branding?.website || "www.codenextit.com";
  const safeHref = website.startsWith("http") ? website : `https://${website}`;

  if (invoice?.status === "DRAFT") {
    notFound();
  }

  if (!invoice) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-5">
        <Card className="w-full max-w-md rounded-2xl border-rose-500/25 bg-card/80 shadow-lg overflow-hidden">
          <CardContent className="p-6 text-center space-y-4">
            <div className="flex justify-center">
              <CodeNextInvoiceLogo headerHex="#FFFFFF" className="h-6 w-auto" />
            </div>
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-500/12 text-rose-600 dark:text-rose-400">
              <ShieldX className="h-7 w-7" />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-xl font-bold tracking-tight">Invoice Not Verified</h1>
              <p className="text-sm text-muted-foreground leading-relaxed">
                This verification link does not match an official invoice record from {companyName}.
                If this was a draft preview, please request the final issued invoice.
              </p>
            </div>
            <div className="pt-2">
              <Link
                href={safeHref}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border px-4 py-2 text-xs font-semibold hover:bg-muted transition-colors"
              >
                <Globe className="h-3.5 w-3.5" /> Visit {website}
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const totalAmount = Number(invoice.totalAmount);
  const paidAmount = Number(invoice.paidAmount);
  const balance = Math.max(0, totalAmount - paidAmount);
  const meta = statusMeta(invoice.status);
  const StatusIcon = meta.icon;
  const paidPct = totalAmount > 0 ? Math.min(100, Math.round((paidAmount / totalAmount) * 100)) : 0;

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-muted/30 to-primary/[0.04] flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-lg space-y-4">
        <Card className="rounded-2xl border-border/60 bg-card/85 backdrop-blur-sm shadow-lg overflow-hidden">
          {/* Header Brand Band */}
          <div className="flex items-center justify-between gap-3 border-b border-border/50 bg-white dark:bg-card px-5 py-4">
            <CodeNextInvoiceLogo headerHex="#FFFFFF" className="h-5 w-auto shrink-0" />
            <Badge
              variant="outline"
              className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 text-emerald-700 dark:text-emerald-400 border-emerald-500/30 text-[10px] font-bold px-2.5 py-0.5"
            >
              <ShieldCheck className="h-3 w-3" /> Authentic Record
            </Badge>
          </div>

          {/* Status Highlight Banner */}
          <div
            className={cn(
              "px-5 py-4 bg-gradient-to-br border-b flex items-center justify-between gap-3",
              meta.ringClass
            )}
          >
            <div className="space-y-0.5 min-w-0">
              <p className="text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                Invoice Verification
              </p>
              <p className="font-mono text-lg font-bold tracking-tight truncate">
                {invoice.invoiceNumber}
              </p>
            </div>
            <Badge
              variant="outline"
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold shrink-0",
                meta.className
              )}
            >
              <StatusIcon className="h-3.5 w-3.5" />
              {meta.label}
            </Badge>
          </div>

          <CardContent className="p-5 space-y-4">
            {/* Key Details */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div className="rounded-xl border border-border/50 bg-muted/25 p-3">
                <p className="text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Issued To
                </p>
                <p className="font-semibold mt-0.5 truncate">
                  {invoice.client.companyName || invoice.client.name}
                </p>
              </div>
              <div className="rounded-xl border border-border/50 bg-muted/25 p-3">
                <p className="text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Service / Subject
                </p>
                <p className="font-semibold mt-0.5 truncate">
                  {invoice.service?.name || invoice.title}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground px-1">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-primary" />
                Issued: <strong className="text-foreground">{formatDate(invoice.issueDate)}</strong>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-primary" />
                Due: <strong className="text-foreground">{formatDate(invoice.dueDate)}</strong>
              </span>
            </div>

            {/* Financial Summary */}
            <div className="rounded-2xl border border-border/60 bg-muted/20 p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Total Amount</span>
                <span className="font-mono tabular-nums font-semibold text-sm">
                  {formatCurrency(totalAmount, invoice.currency)}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Verified Paid</span>
                <span className="font-mono tabular-nums font-semibold text-sm text-emerald-600 dark:text-emerald-400">
                  {formatCurrency(paidAmount, invoice.currency)}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-background overflow-hidden">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all"
                  style={{ width: `${paidPct}%` }}
                />
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-border/50 text-xs">
                <span className="font-semibold">Outstanding Balance</span>
                <span
                  className={cn(
                    "font-mono tabular-nums font-bold text-base",
                    balance > 0
                      ? "text-rose-600 dark:text-rose-400"
                      : "text-emerald-600 dark:text-emerald-400"
                  )}
                >
                  {formatCurrency(balance, invoice.currency)}
                </span>
              </div>
            </div>

            {/* Verified Payment History */}
            {invoice.payments.length > 0 && (
              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <CreditCard className="h-3.5 w-3.5 text-primary" /> Verified Payments
                </p>
                <div className="space-y-1.5">
                  {invoice.payments.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-border/50 bg-background/60 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold">{p.method.replace(/_/g, " ")}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {formatDate(p.paidAt)}
                          {p.trxId ? ` · Ref: ${p.trxId.slice(0, 14)}` : ""}
                        </p>
                      </div>
                      <span className="font-mono tabular-nums font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                        {formatCurrency(Number(p.amount), p.currency)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <p className="text-[11px] text-center text-muted-foreground italic pt-1 border-t border-border/40">
              Verified directly against {companyName}&apos;s official billing records.
            </p>
          </CardContent>
        </Card>

        <div className="flex items-center justify-center gap-3 text-[11px] text-muted-foreground">
          <a
            href={safeHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
          >
            <Globe className="h-3 w-3" /> {website}
          </a>
          {branding?.email && (
            <>
              <span>·</span>
              <span>{branding.email}</span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
