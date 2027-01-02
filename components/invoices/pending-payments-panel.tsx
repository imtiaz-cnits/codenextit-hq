"use client";

import { useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  Eye,
  FileText,
  Loader2,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import {
  approveClientPayment,
  rejectClientPayment,
  type SerializedPendingPayment,
} from "@/app/actions/payments";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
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
import { formatCurrency, formatDateTime } from "@/lib/format";

interface PendingPaymentsPanelProps {
  payments: SerializedPendingPayment[];
  onResolved: () => void;
}

export function PendingPaymentsPanel({
  payments,
  onResolved,
}: PendingPaymentsPanelProps) {
  const [inspecting, setInspecting] = useState<SerializedPendingPayment | null>(null);
  const [approveTarget, setApproveTarget] = useState<SerializedPendingPayment | null>(null);
  const [rejectTarget, setRejectTarget] = useState<SerializedPendingPayment | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [busy, setBusy] = useState(false);

  const handleApprove = async () => {
    if (!approveTarget) return;
    setBusy(true);
    try {
      const res = await approveClientPayment(approveTarget.id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      const d = res.data;
      const unlockNote = d.licenseUnlocked
        ? ` Linked software license auto-unlocked (${d.licenseStatus})!`
        : "";
      toast.success(
        `Approved & settled ${d.invoiceNumber} (${d.invoiceStatus}).${unlockNote}`
      );
      setApproveTarget(null);
      setInspecting(null);
      onResolved();
    } finally {
      setBusy(false);
    }
  };

  const handleReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    if (rejectReason.trim().length < 3) {
      toast.error("Please provide a clear rejection reason for the client.");
      return;
    }

    setBusy(true);
    try {
      const res = await rejectClientPayment(rejectTarget.id, rejectReason.trim());
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Payment proof rejected.");
      setRejectTarget(null);
      setRejectReason("");
      setInspecting(null);
      onResolved();
    } finally {
      setBusy(false);
    }
  };

  if (payments.length === 0) {
    return (
      <Card className="rounded-2xl bg-card/60 border-border/60 shadow-sm">
        <CardContent className="py-14 text-center space-y-2.5">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <p className="text-sm font-semibold">No pending payment proofs</p>
          <p className="text-xs text-muted-foreground max-w-sm mx-auto">
            All client-submitted bKash, Nagad, and bank slips have been reviewed.
          </p>
        </CardContent>
      </Card>
    );
  }

  const isImageProof = Boolean(inspecting?.proofMimeType?.startsWith("image/"));

  return (
    <>
      {/* Mobile Cards */}
      <div className="md:hidden space-y-3">
        {payments.map((p) => (
          <Card
            key={p.id}
            className="group overflow-hidden rounded-2xl transition-all duration-300 hover:shadow-lg hover:-translate-y-0.5 bg-card/65 border border-amber-500/30"
          >
            <CardContent className="p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-mono text-xs font-bold">{p.invoiceNumber}</p>
                  <p className="text-sm font-semibold truncate">{p.clientName}</p>
                </div>
                <p className="font-mono text-sm font-bold text-amber-600 dark:text-amber-400">
                  {formatCurrency(p.amount, p.currency)}
                </p>
              </div>

              <div className="text-xs text-muted-foreground space-y-0.5">
                <div>
                  {p.method.replace(/_/g, " ")} {p.trxId ? `· TrxID: ${p.trxId}` : ""}
                </div>
                {p.senderAccount && <div>From: {p.senderAccount}</div>}
                <div>Submitted: {formatDateTime(p.createdAt)}</div>
              </div>

              <div className="flex flex-wrap justify-end gap-1.5 pt-2 border-t border-border/50">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 px-2.5 text-xs cursor-pointer"
                  onClick={() => setInspecting(p)}
                >
                  <Eye className="h-3.5 w-3.5 mr-1" /> Inspect
                </Button>
                <Button
                  size="sm"
                  className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                  onClick={() => setApproveTarget(p)}
                >
                  <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Approve
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 px-2.5 text-xs text-destructive hover:text-destructive cursor-pointer"
                  onClick={() => {
                    setRejectReason("");
                    setRejectTarget(p);
                  }}
                >
                  <XCircle className="h-3.5 w-3.5 mr-1" /> Reject
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Desktop Table */}
      <Card className="hidden md:block rounded-2xl bg-card/60 border-border/60 shadow-sm overflow-hidden">
        <CardHeader className="py-3.5 px-5 border-b border-border/50 bg-amber-500/[0.04]">
          <CardTitle className="text-base">
            Pending Payment Proofs ({payments.length})
          </CardTitle>
          <CardDescription className="text-xs">
            Inspect client-submitted bKash, Nagad, and bank slips — approving atomically settles the
            invoice, posts to the ledger, and auto-unlocks linked services.
          </CardDescription>
        </CardHeader>
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40 hover:bg-muted/40">
              <TableHead>Invoice &amp; Client</TableHead>
              <TableHead>Method &amp; Reference</TableHead>
              <TableHead className="text-right">Submitted Amount</TableHead>
              <TableHead className="text-right">Invoice Balance</TableHead>
              <TableHead>Submitted At</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {payments.map((p) => {
              const remaining = Math.max(0, p.invoiceTotal - p.invoicePaid);
              return (
                <TableRow key={p.id}>
                  <TableCell>
                    <div className="font-mono text-xs font-semibold">{p.invoiceNumber}</div>
                    <div className="text-xs text-muted-foreground">{p.clientName}</div>
                  </TableCell>
                  <TableCell className="text-xs">
                    <div className="flex items-center gap-1.5">
                      <Badge variant="outline" className="text-[10px]">
                        {p.method.replace(/_/g, " ")}
                      </Badge>
                      {p.trxId && <span className="font-mono font-medium">{p.trxId}</span>}
                    </div>
                    {p.senderAccount && (
                      <div className="text-[11px] text-muted-foreground mt-0.5">
                        From: {p.senderAccount}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs font-bold text-amber-600 dark:text-amber-400">
                    {formatCurrency(p.amount, p.currency)}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs text-muted-foreground">
                    {formatCurrency(remaining, p.currency)} /{" "}
                    {formatCurrency(p.invoiceTotal, p.currency)}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                    {formatDateTime(p.createdAt)}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 px-2 text-xs cursor-pointer"
                        onClick={() => setInspecting(p)}
                      >
                        <Eye className="h-3.5 w-3.5 mr-1" /> Inspect
                      </Button>
                      <Button
                        size="sm"
                        className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                        onClick={() => setApproveTarget(p)}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Approve
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 px-2 text-xs text-destructive hover:text-destructive cursor-pointer"
                        onClick={() => {
                          setRejectReason("");
                          setRejectTarget(p);
                        }}
                      >
                        <XCircle className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Card>

      {/* Inspect Proof Modal */}
      <Dialog
        open={Boolean(inspecting)}
        onOpenChange={(isOpen) => {
          if (!isOpen) setInspecting(null);
        }}
      >
        <DialogContent className="max-w-xl max-h-[85vh] overflow-y-auto p-5 space-y-3">
          <DialogHeader>
            <DialogTitle className="text-lg">
              Payment Proof — {inspecting?.invoiceNumber}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Submitted by <strong>{inspecting?.clientName}</strong> on{" "}
              {inspecting ? formatDateTime(inspecting.createdAt) : ""}
            </DialogDescription>
          </DialogHeader>

          {inspecting && (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 rounded-lg border border-border/50 bg-card/45 p-3">
                <div>
                  <p className="text-muted-foreground">Submitted</p>
                  <p className="font-mono font-bold text-sm mt-0.5">
                    {formatCurrency(inspecting.amount, inspecting.currency)}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">Remaining Due</p>
                  <p className="font-mono font-semibold text-sm mt-0.5">
                    {formatCurrency(
                      Math.max(0, inspecting.invoiceTotal - inspecting.invoicePaid),
                      inspecting.currency
                    )}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">Method / TrxID</p>
                  <p className="font-semibold mt-0.5">
                    {inspecting.method.replace(/_/g, " ")}
                  </p>
                  {inspecting.trxId && (
                    <p className="font-mono text-[11px] text-muted-foreground">
                      {inspecting.trxId}
                    </p>
                  )}
                </div>
              </div>

              {(inspecting.senderAccount || inspecting.notes) && (
                <div className="rounded-lg border border-border/50 bg-muted/20 p-3 space-y-1">
                  {inspecting.senderAccount && (
                    <p>
                      <span className="text-muted-foreground">Sender Account:</span>{" "}
                      <strong>{inspecting.senderAccount}</strong>
                    </p>
                  )}
                  {inspecting.notes && (
                    <p>
                      <span className="text-muted-foreground">Client Notes:</span>{" "}
                      {inspecting.notes}
                    </p>
                  )}
                </div>
              )}

              {/* Attachment Preview */}
              {inspecting.proofUrl ? (
                <div className="rounded-xl border border-border/60 bg-muted/20 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">
                      Attached Proof ({inspecting.proofFileName ?? "receipt"})
                    </span>
                    <Button variant="ghost" size="sm" asChild className="h-7 px-2 text-xs">
                      <a href={inspecting.proofUrl} target="_blank" rel="noopener noreferrer">
                        Open Original <ExternalLink className="ml-1 h-3 w-3" />
                      </a>
                    </Button>
                  </div>
                  {isImageProof ? (
                    <div className="rounded-lg overflow-hidden border border-border bg-background flex justify-center">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={inspecting.proofUrl}
                        alt={`Payment proof for ${inspecting.invoiceNumber}`}
                        className="max-h-[320px] w-auto object-contain"
                      />
                    </div>
                  ) : (
                    <div className="flex items-center justify-between rounded-lg border border-border bg-background p-3">
                      <div className="flex items-center gap-2">
                        <FileText className="h-5 w-5 text-primary" />
                        <span>PDF Document Attached</span>
                      </div>
                      <Button variant="outline" size="sm" asChild className="h-7 text-xs">
                        <a href={inspecting.proofUrl} target="_blank" rel="noopener noreferrer">
                          Preview / Download PDF
                        </a>
                      </Button>
                    </div>
                  )}
                </div>
              ) : (
                <p className="rounded-lg border border-dashed border-border p-3 text-center text-muted-foreground">
                  No receipt file attached (TrxID submission only).
                </p>
              )}

              <DialogFooter className="flex flex-col sm:flex-row gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  className="text-destructive hover:text-destructive cursor-pointer"
                  onClick={() => {
                    setRejectReason("");
                    setRejectTarget(inspecting);
                  }}
                >
                  <XCircle className="mr-1.5 h-4 w-4" /> Reject
                </Button>
                <Button
                  type="button"
                  className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                  onClick={() => setApproveTarget(inspecting)}
                >
                  <CheckCircle2 className="mr-1.5 h-4 w-4" /> Approve &amp; Settle
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Approve Confirmation */}
      <AlertDialog
        open={Boolean(approveTarget)}
        onOpenChange={(isOpen) => {
          if (!isOpen) setApproveTarget(null);
        }}
      >
        <AlertDialogContent className="p-5">
          <AlertDialogHeader>
            <AlertDialogTitle>Approve &amp; settle this payment?</AlertDialogTitle>
            <AlertDialogDescription>
              Approving{" "}
              <strong>
                {approveTarget
                  ? formatCurrency(approveTarget.amount, approveTarget.currency)
                  : ""}
              </strong>{" "}
              for <strong>{approveTarget?.invoiceNumber}</strong> will atomically update the
              invoice balance, post an INCOME ledger transaction, and auto-unlock any linked
              suspended software license.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void handleApprove()}
              disabled={busy}
              className="bg-emerald-600 text-white hover:bg-emerald-700"
            >
              {busy ? "Settling..." : "Approve & Settle"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Reject Reason Modal */}
      <Dialog
        open={Boolean(rejectTarget)}
        onOpenChange={(isOpen) => {
          if (!isOpen) setRejectTarget(null);
        }}
      >
        <DialogContent className="max-w-md p-5 space-y-3">
          <DialogHeader>
            <DialogTitle className="text-lg">Reject Payment Proof</DialogTitle>
            <DialogDescription className="text-xs">
              Explain why <strong>{rejectTarget?.invoiceNumber}</strong> payment proof was rejected
              so the client can submit a corrected slip.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleReject} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="reject-reason">Rejection Reason *</Label>
              <Textarea
                id="reject-reason"
                required
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="e.g. TrxID not found in bKash statement or screenshot amount mismatch"
              />
            </div>
            <DialogFooter>
              <Button
                type="submit"
                variant="destructive"
                className="w-full cursor-pointer"
                disabled={busy}
              >
                {busy ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Rejecting...
                  </>
                ) : (
                  "Confirm Rejection"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
