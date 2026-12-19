"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Archive,
  Building2,
  CreditCard,
  Edit,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Receipt,
  MessageSquare,
} from "lucide-react";
import { toast } from "sonner";
import {
  archiveClient,
  getClientById,
  type SerializedClientDetail,
  type SerializedClientSummary,
} from "@/app/actions/clients";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { avatarColor, formatCurrency, formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

interface ClientDetailDialogProps {
  clientId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit: (client: SerializedClientSummary) => void;
  onArchived: () => void;
}

function statusBadgeClass(status: string): string {
  switch (status.toUpperCase()) {
    case "ACTIVE":
    case "PAID":
      return "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30";
    case "OVERDUE":
    case "SUSPENDED":
    case "ARCHIVED":
      return "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30";
    case "PARTIAL":
    case "WARNING":
    case "GRACE":
      return "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30";
    default:
      return "bg-muted text-muted-foreground border-border";
  }
}

export function ClientDetailDialog({
  clientId,
  open,
  onOpenChange,
  onEdit,
  onArchived,
}: ClientDetailDialogProps) {
  const [detail, setDetail] = useState<SerializedClientDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [archiving, setArchiving] = useState(false);

  useEffect(() => {
    if (!open || !clientId) {
      setDetail(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    void getClientById(clientId).then((res) => {
      if (cancelled) return;
      if (res.ok) {
        setDetail(res.data);
      } else {
        toast.error(res.error);
      }
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [open, clientId]);

  const handleArchive = async () => {
    if (!detail) return;
    setArchiving(true);
    try {
      const res = await archiveClient(detail.id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Client archived.");
      setConfirmArchive(false);
      onOpenChange(false);
      onArchived();
    } finally {
      setArchiving(false);
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto rounded-2xl p-5 space-y-3">
          <DialogHeader>
            <div className="flex items-start justify-between gap-3 pr-6">
              <div className="flex items-center gap-3 min-w-0">
                <Avatar className="h-11 w-11 shrink-0">
                  <AvatarFallback
                    className={cn(
                      "text-white",
                      avatarColor(detail?.companyName ?? "Client")
                    )}
                  >
                    <Building2 className="h-5 w-5" />
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <DialogTitle className="text-xl font-bold truncate">
                    {detail?.companyName ?? "Client Profile"}
                  </DialogTitle>
                  <DialogDescription className="text-xs mt-0.5 truncate">
                    {detail ? `Primary contact: ${detail.name}` : "Loading client summary..."}
                  </DialogDescription>
                </div>
              </div>
              {detail && (
                <Badge
                  variant="outline"
                  className={cn("capitalize text-xs", statusBadgeClass(detail.status))}
                >
                  {detail.status}
                </Badge>
              )}
            </div>
          </DialogHeader>

          {loading || !detail ? (
            <div className="py-12 flex items-center justify-center text-muted-foreground text-sm gap-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading client details...
            </div>
          ) : (
            <div className="space-y-3">
              {/* Contact & Totals */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="rounded-lg border border-border/50 bg-card/45 p-3">
                  <p className="text-[11px] text-muted-foreground uppercase tracking-wider">
                    Total Invoiced
                  </p>
                  <p className="text-base font-bold mt-0.5">
                    {formatCurrency(detail.totals.totalInvoiced, detail.currency)}
                  </p>
                </div>
                <div className="rounded-lg border border-border/50 bg-card/45 p-3">
                  <p className="text-[11px] text-muted-foreground uppercase tracking-wider">
                    Total Paid
                  </p>
                  <p className="text-base font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                    {formatCurrency(detail.totals.totalPaid, detail.currency)}
                  </p>
                </div>
                <div className="rounded-lg border border-border/50 bg-card/45 p-3">
                  <p className="text-[11px] text-muted-foreground uppercase tracking-wider">
                    Outstanding Due
                  </p>
                  <p className="text-base font-bold text-rose-600 dark:text-rose-400 mt-0.5">
                    {formatCurrency(detail.totals.totalDue, detail.currency)}
                  </p>
                </div>
              </div>

              <div className="rounded-lg border border-border/50 bg-muted/20 p-3 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Mail className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{detail.email || "No email"}</span>
                </div>
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Phone className="h-3.5 w-3.5 shrink-0" />
                  <span>{detail.phone || "No phone"}</span>
                </div>
                {detail.whatsapp && (
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <MessageSquare className="h-3.5 w-3.5 shrink-0" />
                    <span>WhatsApp: {detail.whatsapp}</span>
                  </div>
                )}
                {detail.address && (
                  <div className="flex items-center gap-2 text-muted-foreground sm:col-span-2">
                    <MapPin className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{detail.address}</span>
                  </div>
                )}
              </div>

              {/* Linked Services */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Services ({detail.services.length})
                  </h4>
                  <Button variant="ghost" size="sm" asChild className="h-7 text-xs px-2">
                    <Link href="/billing/services">
                      <CreditCard className="mr-1 h-3.5 w-3.5" />
                      Manage Services
                    </Link>
                  </Button>
                </div>
                {detail.services.length === 0 ? (
                  <p className="text-xs text-muted-foreground rounded-lg border border-dashed border-border p-3 text-center">
                    No services configured for this client yet.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {detail.services.map((svc) => (
                      <div
                        key={svc.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-border/50 bg-card/45 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-medium truncate">{svc.name}</p>
                          <p className="text-[11px] text-muted-foreground">
                            {svc.billingType.replace(/_/g, " ")}
                            {svc.billingCycle ? ` · ${svc.billingCycle}` : ""}
                            {svc.nextBillingDate
                              ? ` · Next: ${formatDate(svc.nextBillingDate)}`
                              : ""}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono font-semibold">
                            {formatCurrency(svc.amount, svc.currency)}
                          </span>
                          {svc.licenseStatus && (
                            <Badge
                              variant="outline"
                              className={cn("text-[10px]", statusBadgeClass(svc.licenseStatus))}
                            >
                              {svc.licenseStatus}
                            </Badge>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Recent Invoices */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Recent Invoices ({detail.recentInvoices.length})
                  </h4>
                  <Button variant="ghost" size="sm" asChild className="h-7 text-xs px-2">
                    <Link href="/finance/invoices">
                      <Receipt className="mr-1 h-3.5 w-3.5" />
                      All Invoices
                    </Link>
                  </Button>
                </div>
                {detail.recentInvoices.length === 0 ? (
                  <p className="text-xs text-muted-foreground rounded-lg border border-dashed border-border p-3 text-center">
                    No invoices generated for this client yet.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {detail.recentInvoices.slice(0, 5).map((inv) => (
                      <div
                        key={inv.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-border/50 bg-card/45 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-mono font-medium">{inv.invoiceNumber}</span>
                          <span className="text-muted-foreground ml-2">
                            Due {formatDate(inv.dueDate)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono">
                            {formatCurrency(inv.totalAmount, inv.currency)}
                          </span>
                          <Badge
                            variant="outline"
                            className={cn("text-[10px]", statusBadgeClass(inv.status))}
                          >
                            {inv.status}
                          </Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {detail.notes && (
                <div className="rounded-lg border border-border/50 bg-muted/20 p-3 text-xs">
                  <p className="font-semibold text-muted-foreground mb-1">Notes</p>
                  <p className="whitespace-pre-line">{detail.notes}</p>
                </div>
              )}

              {/* Footer actions */}
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/50">
                {detail.status !== "archived" ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="text-destructive hover:text-destructive cursor-pointer"
                    onClick={() => setConfirmArchive(true)}
                  >
                    <Archive className="mr-1.5 h-3.5 w-3.5" />
                    Archive Client
                  </Button>
                ) : (
                  <span className="text-xs text-muted-foreground">Account is archived</span>
                )}
                <Button
                  type="button"
                  size="sm"
                  className="cursor-pointer"
                  onClick={() => {
                    onOpenChange(false);
                    onEdit(detail);
                  }}
                >
                  <Edit className="mr-1.5 h-3.5 w-3.5" />
                  Edit Client
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmArchive} onOpenChange={setConfirmArchive}>
        <AlertDialogContent className="p-5">
          <AlertDialogHeader>
            <AlertDialogTitle>Archive client account?</AlertDialogTitle>
            <AlertDialogDescription>
              This marks <strong>{detail?.companyName}</strong> as archived without deleting any
              historical invoices, services, or payments.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={archiving}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleArchive}
              disabled={archiving}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {archiving ? "Archiving..." : "Confirm Archive"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
