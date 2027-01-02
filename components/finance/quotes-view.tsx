"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { QuoteStatus } from "@prisma/client";
import {
  ArrowRightLeft,
  CheckCircle2,
  Clock,
  Download,
  Edit,
  Eye,
  FileText,
  Loader2,
  Plus,
  Printer,
  Search,
  Send,
  Trash2,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeroBanner } from "@/components/ui/page-banner";
import { ViewModeToggle } from "@/components/ui/view-mode-toggle";
import { DataPagination, usePagination } from "@/components/ui/pagination-controls";
import { SearchClearButton } from "@/components/ui/search-clear-button";
import {
  convertQuoteToInvoice,
  deleteQuote,
  listQuotes,
  updateQuoteStatus,
  type SerializedQuote,
} from "@/app/actions/quotes";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatCurrency, formatDate } from "@/lib/format";
import {
  buildInitialStudioDraft,
  type WorkspaceBrandingInfo,
} from "@/lib/invoice-templates";
import { buildQuoteStudioDetail } from "@/lib/quote-studio";
import { buildProposalDraftFromTemplate } from "@/lib/quote-templates";
import { QuotationLetterheadPaper } from "@/components/invoices/studio/quotation-letterhead-paper";
import { ScaledA4Preview } from "@/components/invoices/studio/scaled-a4-preview";
import { QuoteFormSheet } from "./quote-form-sheet";

const DEFAULT_BRANDING: WorkspaceBrandingInfo = {
  companyName: "CodeNext IT",
  tagline: "Open New Door of Possibilities",
  website: "www.codenextit.com",
  email: "codenextit@gmail.com",
  phone: "+880 1788 428 280 , +880 1300 793 313",
  address: "4th Floor, Hazi Akbar Ali Super Market, A. Hamid Rd, Pabna",
  logoUrl: null,
};

interface QuotesViewProps {
  initialQuotes: SerializedQuote[];
  clients: Array<{ id: string; companyName: string; currency: string }>;
  projects: Array<{ id: string; name: string; clientId: string | null }>;
  branding?: WorkspaceBrandingInfo;
}

function statusBadgeClass(status: QuoteStatus): string {
  switch (status) {
    case "ACCEPTED":
      return "bg-emerald-500/10 text-emerald-600 border-emerald-500/20";
    case "SENT":
      return "bg-sky-500/10 text-sky-600 border-sky-500/20";
    case "REJECTED":
      return "bg-rose-500/10 text-rose-500 border-rose-500/20";
    case "EXPIRED":
      return "bg-amber-500/10 text-amber-600 border-amber-500/20";
    default:
      return "bg-muted text-muted-foreground border-border";
  }
}

export function QuotesView({
  initialQuotes,
  clients,
  projects,
  branding = DEFAULT_BRANDING,
}: QuotesViewProps) {
  const [quotes, setQuotes] = useState<SerializedQuote[]>(initialQuotes);
  const [tab, setTab] = useState<"all" | "DRAFT" | "SENT" | "ACCEPTED" | "CLOSED">("all");
  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState<"card" | "list">("list");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<SerializedQuote | null>(null);
  const [previewQuote, setPreviewQuote] = useState<SerializedQuote | null>(null);
  const [convertTarget, setConvertTarget] = useState<SerializedQuote | null>(null);
  const [converting, setConverting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<SerializedQuote | null>(null);
  const [deleting, setDeleting] = useState(false);

  const kpis = useMemo(() => {
    let openPipelineBDT = 0;
    let acceptedCount = 0;
    let convertedCount = 0;
    for (const q of quotes) {
      if ((q.status === "SENT" || q.status === "ACCEPTED") && q.currency === "BDT") {
        openPipelineBDT += q.totalAmount;
      }
      if (q.status === "ACCEPTED") acceptedCount += 1;
      if (q.convertedInvoiceId) convertedCount += 1;
    }
    return { openPipelineBDT, acceptedCount, convertedCount, totalCount: quotes.length };
  }, [quotes]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return quotes.filter((q) => {
      if (tab === "DRAFT" && q.status !== "DRAFT") return false;
      if (tab === "SENT" && q.status !== "SENT") return false;
      if (tab === "ACCEPTED" && q.status !== "ACCEPTED") return false;
      if (tab === "CLOSED" && q.status !== "REJECTED" && q.status !== "EXPIRED") return false;
      if (!query) return true;
      return (
        q.number.toLowerCase().includes(query) ||
        q.title.toLowerCase().includes(query) ||
        (q.clientName ?? "").toLowerCase().includes(query)
      );
    });
  }, [quotes, tab, search]);

  async function refreshQuotes() {
    const res = await listQuotes();
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    setQuotes(res.data);
  }

  async function handleStatusChange(quoteId: string, nextStatus: QuoteStatus) {
    const res = await updateQuoteStatus(quoteId, nextStatus);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(`Quotation marked ${nextStatus}.`);
    await refreshQuotes();
  }

  async function handleDownloadPdf(q: SerializedQuote) {
    try {
      const { downloadQuotePdf } = await import("@/lib/pdf/quote");
      const lineItems =
        q.items.length > 0
          ? q.items.map((it) => ({
              description: it.description,
              quantity: it.quantity,
              unit_price: it.unitPrice,
              amount: it.lineTotal,
            }))
          : [{ description: q.title, quantity: 1, unit_price: q.totalAmount, amount: q.totalAmount }];

      await downloadQuotePdf(
        {
          number: q.number,
          title: q.title,
          status: q.status,
          currency: q.currency,
          subtotal: q.subtotal,
          tax_rate: q.taxRate,
          tax_amount: q.taxAmount,
          total: q.totalAmount,
          issued_at: q.issuedAt,
          valid_until: q.validUntil,
          notes: q.notes,
        },
        lineItems,
        q.clientName
          ? {
              company_name: q.clientName,
              contact_person: q.clientContact,
              email: q.clientEmail,
              phone: q.clientPhone,
              address: q.clientAddress,
              vat_bin: q.clientVatBin,
            }
          : null
      );
      toast.success(`Downloaded ${q.number}.pdf`);
    } catch {
      toast.error("Could not generate quotation PDF.");
    }
  }

  async function confirmConvert() {
    if (!convertTarget) return;
    setConverting(true);
    const res = await convertQuoteToInvoice(convertTarget.id);
    setConverting(false);
    setConvertTarget(null);

    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(`Converted to invoice ${res.data.invoiceNumber} and marked ACCEPTED.`);
    await refreshQuotes();
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    const res = await deleteQuote(deleteTarget.id);
    setDeleting(false);
    setDeleteTarget(null);

    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("Quotation deleted.");
    await refreshQuotes();
  }

  const pager = usePagination(filtered, 20);
  return (
    <div className="space-y-4">
      <PageHeroBanner
        icon={<FileText className="h-5 w-5" />}
        title="Quotations"
        badge={
          <Badge
            variant="outline"
            className="rounded-full bg-primary/10 text-primary border-primary/20 text-[11px] font-medium px-2.5 py-0.5"
          >
            {kpis.totalCount} Total
          </Badge>
        }
        description="Create itemized proposals, export branded PDFs, and convert accepted quotes to invoices in 1 click."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              asChild
              className="h-10 px-4 rounded-xl bg-background/80 border-border/60 font-medium cursor-pointer"
            >
              <Link href="/finance/quotes/studio" className="cursor-pointer">
                <Printer className="h-4 w-4 mr-1.5" /> A4 Studio
              </Link>
            </Button>
            <Button
              onClick={() => {
                setEditing(null);
                setSheetOpen(true);
              }}
              className="gradient-primary text-primary-foreground shadow-elegant hover:opacity-95 transition-all h-10 px-4 rounded-xl font-semibold cursor-pointer"
            >
              <Plus className="h-4 w-4 mr-1.5" /> New Quotation
            </Button>
          </div>
        }
      />

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="bg-card/75 border-primary/12 shadow-sm">
          <CardContent className="p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Open BDT Pipeline
            </p>
            <p className="text-2xl font-bold mt-1 text-primary">
              {formatCurrency(kpis.openPipelineBDT, "BDT")}
            </p>
          </CardContent>
        </Card>
        <Card className="bg-card/75 border-primary/12 shadow-sm">
          <CardContent className="p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Total Quotes
            </p>
            <p className="text-2xl font-bold mt-1">{kpis.totalCount}</p>
          </CardContent>
        </Card>
        <Card className="bg-card/75 border-primary/12 shadow-sm">
          <CardContent className="p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Accepted
            </p>
            <p className="text-2xl font-bold mt-1 text-emerald-500">{kpis.acceptedCount}</p>
          </CardContent>
        </Card>
        <Card className="bg-card/75 border-primary/12 shadow-sm">
          <CardContent className="p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Converted to Invoices
            </p>
            <p className="text-2xl font-bold mt-1">{kpis.convertedCount}</p>
          </CardContent>
        </Card>
      </div>

      {/* Tabs + Search */}
      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)} className="space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="overflow-x-auto pb-2 -mx-4 px-4 md:mx-0 md:px-0 scrollbar-hide bg-transparent border-none">
            <TabsList className="inline-flex w-auto md:grid md:w-full md:max-w-[750px] md:grid-cols-5 p-1 h-auto bg-card/70 border border-border/60 rounded-2xl shadow-sm backdrop-blur-sm gap-1 whitespace-nowrap">
              <TabsTrigger
                value="all"
                className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
              >
                <FileText className="h-4 w-4" /> All ({quotes.length})
              </TabsTrigger>
              <TabsTrigger
                value="DRAFT"
                className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
              >
                <Clock className="h-4 w-4" /> Draft
              </TabsTrigger>
              <TabsTrigger
                value="SENT"
                className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
              >
                <Send className="h-4 w-4" /> Sent
              </TabsTrigger>
              <TabsTrigger
                value="ACCEPTED"
                className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
              >
                <CheckCircle2 className="h-4 w-4" /> Accepted
              </TabsTrigger>
              <TabsTrigger
                value="CLOSED"
                className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
              >
                <XCircle className="h-4 w-4" /> Closed
              </TabsTrigger>
            </TabsList>
          </div>

          <div className="flex items-center gap-2 w-full lg:w-auto">
            <ViewModeToggle value={viewMode} onChange={setViewMode} />
            <div className="relative flex-1 lg:w-72">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search quote #, title, or client..."
                className="h-10 rounded-xl pl-9 pr-9 bg-card/70 border-border/60 shadow-sm"
              />
              {search && <SearchClearButton onClick={() => setSearch("")} />}
            </div>
          </div>
        </div>

        <TabsContent value={tab} className="outline-none space-y-3">
          {filtered.length === 0 ? (
            <Card className="bg-card/75 border-primary/12 shadow-sm">
              <CardContent className="py-14 text-center text-sm text-muted-foreground">
                No quotations found. Click &ldquo;New Quotation&rdquo; to create your first proposal.
              </CardContent>
            </Card>
          ) : (
            <>
              {/* Desktop Table */}
              <Card
                className={
                  viewMode === "list"
                    ? "hidden md:block bg-card/75 border-primary/12 shadow-sm overflow-hidden"
                    : "hidden"
                }
              >
                <CardHeader className="py-3.5 px-5 border-b border-border/40 bg-muted/10">
                  <CardTitle className="text-base">All quotations ({filtered.length})</CardTitle>
                </CardHeader>
                <Table>
                  <TableHeader className="bg-muted/30">
                    <TableRow className="hover:bg-muted/30">
                      <TableHead>Number</TableHead>
                      <TableHead>Title &amp; Client</TableHead>
                      <TableHead>Dates</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                      <TableHead className="text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pager.pageItems.map((q) => (
                      <TableRow
                        key={q.id}
                        onClick={() => setPreviewQuote(q)}
                        className="cursor-pointer hover:bg-muted/20 transition-colors"
                      >
                        <TableCell className="font-mono text-xs whitespace-nowrap">
                          <div className="font-semibold">{q.number}</div>
                          {q.convertedInvoiceNumber && (
                            <Link
                              href="/finance/invoices"
                              onClick={(e) => e.stopPropagation()}
                              className="text-[10px] text-emerald-500 hover:underline"
                            >
                              → {q.convertedInvoiceNumber}
                            </Link>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="font-medium text-sm">{q.title}</div>
                          <div className="text-xs text-muted-foreground">
                            {q.clientName ?? "Unassigned client"}
                            {q.items.length > 0 ? ` · ${q.items.length} item(s)` : ""}
                          </div>
                        </TableCell>
                        <TableCell className="text-xs whitespace-nowrap">
                          <div>Issued: {formatDate(q.issuedAt)}</div>
                          <div className="text-muted-foreground">
                            Valid: {q.validUntil ? formatDate(q.validUntil) : "—"}
                          </div>
                        </TableCell>
                        <TableCell onClick={(e) => e.stopPropagation()}>
                          <Select
                            value={q.status}
                            onValueChange={(v) => void handleStatusChange(q.id, v as QuoteStatus)}
                          >
                            <SelectTrigger className="h-7 w-28 text-xs cursor-pointer">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="DRAFT">Draft</SelectItem>
                              <SelectItem value="SENT">Sent</SelectItem>
                              <SelectItem value="ACCEPTED">Accepted</SelectItem>
                              <SelectItem value="REJECTED">Rejected</SelectItem>
                              <SelectItem value="EXPIRED">Expired</SelectItem>
                            </SelectContent>
                          </Select>
                        </TableCell>
                        <TableCell className="text-right font-mono font-semibold whitespace-nowrap">
                          {formatCurrency(q.totalAmount, q.currency)}
                        </TableCell>
                        <TableCell
                          className="text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex justify-end gap-1">
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              onClick={() => setPreviewQuote(q)}
                              className="h-8 w-8 cursor-pointer"
                              title="Preview Proposal"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              asChild
                              className="h-8 w-8 cursor-pointer"
                              title="Open A4 Quotation Studio"
                            >
                              <Link href={`/finance/quotes/${q.id}/print`} className="cursor-pointer">
                                <Printer className="h-3.5 w-3.5" />
                              </Link>
                            </Button>
                            {!q.convertedInvoiceId && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => setConvertTarget(q)}
                                className="h-8 text-xs cursor-pointer"
                                title="Convert to Invoice"
                              >
                                <ArrowRightLeft className="h-3.5 w-3.5 mr-1" /> Invoice
                              </Button>
                            )}
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => void handleDownloadPdf(q)}
                              className="h-8 text-xs cursor-pointer"
                              title="Download PDF"
                            >
                              <Download className="h-3.5 w-3.5 mr-1" /> PDF
                            </Button>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              onClick={() => {
                                setEditing(q);
                                setSheetOpen(true);
                              }}
                              className="h-8 w-8 cursor-pointer"
                              title="Edit Quotation"
                            >
                              <Edit className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              onClick={() => setDeleteTarget(q)}
                              className="h-8 w-8 text-destructive hover:bg-destructive/10 cursor-pointer"
                              title="Delete Quotation"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Card>

              {/* Mobile Cards / Desktop Grid */}
              <div
                className={
                  viewMode === "card"
                    ? "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5"
                    : "grid grid-cols-1 gap-3 md:hidden"
                }
              >
                {pager.pageItems.map((q) => (
                  <Card
                    key={q.id}
                    className="group overflow-hidden transition-all duration-300 bg-card/75 border border-primary/12"
                  >
                    <CardContent className="p-4 space-y-2.5">
                      <div className="flex justify-between items-start gap-2">
                        <div className="min-w-0">
                          <div className="font-mono text-xs text-muted-foreground">{q.number}</div>
                          <div className="font-semibold text-sm truncate">{q.title}</div>
                          <div className="text-xs text-muted-foreground">
                            {q.clientName ?? "Unassigned client"}
                          </div>
                        </div>
                        <Badge variant="outline" className={`text-[10px] ${statusBadgeClass(q.status)}`}>
                          {q.status}
                        </Badge>
                      </div>
                      <div className="flex justify-between items-center text-xs">
                        <span className="text-muted-foreground">
                          Valid: {q.validUntil ? formatDate(q.validUntil) : "—"}
                        </span>
                        <span className="font-bold text-sm">
                          {formatCurrency(q.totalAmount, q.currency)}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-2 pt-2 border-t border-border/40">
                        {!q.convertedInvoiceId && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setConvertTarget(q)}
                            className="flex-1 h-8 text-xs cursor-pointer"
                          >
                            <ArrowRightLeft className="h-3.5 w-3.5 mr-1" /> Convert
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void handleDownloadPdf(q)}
                          className="h-8 text-xs cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5 mr-1" /> PDF
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          asChild
                          className="h-8 text-xs cursor-pointer"
                          title="Open A4 Quotation Studio"
                        >
                          <Link href={`/finance/quotes/${q.id}/print`} className="cursor-pointer">
                            <Printer className="h-3.5 w-3.5 mr-1" /> Studio
                          </Link>
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setEditing(q);
                            setSheetOpen(true);
                          }}
                          className="h-8 px-2 cursor-pointer"
                        >
                          <Edit className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setDeleteTarget(q)}
                          className="h-8 px-2 text-destructive cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </>
          )}
          <DataPagination
            page={pager.page}
            totalPages={pager.totalPages}
            totalItems={pager.totalItems}
            startIndex={pager.startIndex}
            endIndex={pager.endIndex}
            onPageChange={pager.setPage}
            className="mt-3"
          />
        </TabsContent>
      </Tabs>

      <QuoteFormSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        editing={editing}
        clients={clients}
        projects={projects}
        onSaved={refreshQuotes}
      />

      {/* A4 Quotation Quick Preview Dialog */}
      <Dialog open={Boolean(previewQuote)} onOpenChange={(o) => !o && setPreviewQuote(null)}>
        <DialogContent className="w-[calc(100vw-2rem)] sm:max-w-[780px] rounded-2xl p-0 gap-0 overflow-hidden bg-background">
          {previewQuote && (() => {
            const qDetail = buildQuoteStudioDetail(previewQuote);
            const qDraft = {
              ...buildInitialStudioDraft(qDetail, branding, null),
              docHeading: "QUOTATION",
              invoiceNoLabel: "Quote No:",
              dueDateLabel: "Valid Until:",
              statusValue: previewQuote.status,
              accentColor: "#4F46E5",
            };
            const qProposal = buildProposalDraftFromTemplate(
              "school_sms_proposal",
              branding,
              qDetail
            );
            return (
              <>
                <div className="border-b border-border/50 bg-muted/20 px-5 py-3.5 pr-12">
                  <DialogHeader className="text-left space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <DialogTitle className="font-mono text-base font-bold">
                            {previewQuote.number}
                          </DialogTitle>
                          <Badge
                            variant="outline"
                            className={`capitalize text-[10px] ${statusBadgeClass(previewQuote.status)}`}
                          >
                            {previewQuote.status.toLowerCase()}
                          </Badge>
                        </div>
                        <DialogDescription className="text-xs mt-0.5">
                          {previewQuote.title} · {previewQuote.clientName ?? "Unassigned client"}
                        </DialogDescription>
                      </div>
                      <Button
                        asChild
                        size="sm"
                        variant="outline"
                        className="h-8 rounded-lg px-2.5 text-xs border-primary/25 bg-primary/[0.06] text-primary hover:bg-primary/15 hover:text-primary cursor-pointer"
                      >
                        <Link href={`/finance/quotes/${previewQuote.id}/print`}>
                          <Printer className="h-3.5 w-3.5 mr-1.5" /> Open in A4 Studio
                        </Link>
                      </Button>
                    </div>
                  </DialogHeader>
                </div>

                <div className="max-h-[68vh] overflow-y-auto p-4 sm:p-5">
                  <ScaledA4Preview>
                    <QuotationLetterheadPaper
                      draft={qDraft}
                      proposal={qProposal}
                      onDraftChange={() => {}}
                      onProposalChange={() => {}}
                    />
                  </ScaledA4Preview>
                </div>

                <DialogFooter className="flex flex-row flex-nowrap items-center justify-end gap-2 px-4 sm:px-5 py-3 border-t border-border/50 bg-card/60 overflow-x-auto scrollbar-hide">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void handleDownloadPdf(previewQuote)}
                    className="shrink-0 whitespace-nowrap h-8 px-2.5 rounded-lg text-xs cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5 mr-1.5" /> Download PDF
                  </Button>
                  <Button
                    asChild
                    type="button"
                    variant="outline"
                    size="sm"
                    className="shrink-0 whitespace-nowrap h-8 px-2.5 rounded-lg text-xs cursor-pointer"
                  >
                    <Link href={`/finance/quotes/${previewQuote.id}/print`}>
                      <Printer className="h-3.5 w-3.5 mr-1.5" /> Open in A4 Studio
                    </Link>
                  </Button>
                  {!previewQuote.convertedInvoiceId && (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        const target = previewQuote;
                        setPreviewQuote(null);
                        setConvertTarget(target);
                      }}
                      className="shrink-0 whitespace-nowrap h-8 px-3 rounded-lg text-xs gradient-primary text-primary-foreground cursor-pointer"
                    >
                      <ArrowRightLeft className="h-3.5 w-3.5 mr-1.5" /> Convert to Invoice
                    </Button>
                  )}
                </DialogFooter>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={Boolean(convertTarget)}
        onOpenChange={(o) => !o && setConvertTarget(null)}
      >
        <AlertDialogContent className="p-5 space-y-3">
          <AlertDialogHeader>
            <AlertDialogTitle>Convert {convertTarget?.number} to Invoice?</AlertDialogTitle>
            <AlertDialogDescription>
              This atomically creates a SENT invoice with all line items from this proposal (due in 15 days) and marks the quotation as ACCEPTED.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="cursor-pointer">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmConvert}
              disabled={converting}
              className="cursor-pointer"
            >
              {converting && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}
              Convert to Invoice
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
      >
        <AlertDialogContent className="p-5 space-y-3">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Quotation {deleteTarget?.number}?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the quotation and its line items. Any previously converted invoices will remain intact.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="cursor-pointer">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDelete}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90 cursor-pointer"
            >
              {deleting && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
