"use client";

import { useEffect, useState } from "react";
import { Banknote, Loader2 } from "lucide-react";
import { toast } from "sonner";
import type { PaymentMethod } from "@prisma/client";
import { recordAdminPayment } from "@/app/actions/payments";
import { Button } from "@/components/ui/button";
import { FlatDatePicker } from "@/components/ui/flat-date-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatCurrency, toLocalDateString } from "@/lib/format";

export interface RecordPaymentTarget {
  id: string;
  invoiceNumber: string;
  clientName: string;
  currency: string;
  dueAmount: number;
}

interface RecordPaymentDialogProps {
  target: RecordPaymentTarget | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRecorded: () => void;
}

export function RecordPaymentDialog({
  target,
  open,
  onOpenChange,
  onRecorded,
}: RecordPaymentDialogProps) {
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("BKASH");
  const [trxId, setTrxId] = useState("");
  const [senderAccount, setSenderAccount] = useState("");
  const [paidDate, setPaidDate] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open || !target) return;
    setAmount(String(target.dueAmount));
    setMethod("BKASH");
    setTrxId("");
    setSenderAccount("");
    setPaidDate(toLocalDateString(new Date()));
    setNotes("");
  }, [open, target]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!target) return;

    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      toast.error("Enter a valid payment amount greater than 0.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await recordAdminPayment({
        invoiceId: target.id,
        amount: parsedAmount,
        method,
        trxId: trxId.trim() || null,
        senderAccount: senderAccount.trim() || null,
        paidAt: paidDate ? `${paidDate}T12:00:00.000Z` : undefined,
        notes: notes.trim() || null,
      });

      if (!res.ok) {
        toast.error(res.error);
        return;
      }

      const d = res.data;
      const unlockMsg = d.licenseUnlocked
        ? ` Linked software license auto-unlocked (${d.licenseStatus}).`
        : "";
      toast.success(
        `Payment settled (${d.invoiceNumber} → ${d.invoiceStatus}).${unlockMsg}`
      );
      onOpenChange(false);
      onRecorded();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md p-5 space-y-3">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg">
            <Banknote className="h-5 w-5 text-emerald-600 shrink-0" />
            <span>Record Verified Payment</span>
          </DialogTitle>
          <DialogDescription className="text-xs">
            {target
              ? `${target.invoiceNumber} · ${target.clientName} · Remaining due: ${formatCurrency(target.dueAmount, target.currency)}`
              : "Record an admin-verified payment."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="rec-pay-amount">Amount ({target?.currency ?? "BDT"}) *</Label>
              <Input
                id="rec-pay-amount"
                type="number"
                min="0.01"
                step="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="e.g. 15000"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rec-pay-method">Method *</Label>
              <Select value={method} onValueChange={(v) => setMethod(v as PaymentMethod)}>
                <SelectTrigger id="rec-pay-method">
                  <SelectValue placeholder="Payment method" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="BKASH">bKash</SelectItem>
                  <SelectItem value="NAGAD">Nagad</SelectItem>
                  <SelectItem value="ROCKET">Rocket</SelectItem>
                  <SelectItem value="BANK_TRANSFER">Bank Transfer</SelectItem>
                  <SelectItem value="CASH">Cash</SelectItem>
                  <SelectItem value="OTHER">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="rec-pay-trx">Transaction ID / Ref</Label>
              <Input
                id="rec-pay-trx"
                value={trxId}
                onChange={(e) => setTrxId(e.target.value)}
                placeholder="e.g. BKH8A91X20"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Payment Date</Label>
              <FlatDatePicker
                date={paidDate}
                onChange={setPaidDate}
                placeholder="Select payment date"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="rec-pay-sender">Sender Account / Number (Optional)</Label>
            <Input
              id="rec-pay-sender"
              value={senderAccount}
              onChange={(e) => setSenderAccount(e.target.value)}
              placeholder="e.g. 01711-000000 or Dutch-Bangla Bank"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="rec-pay-notes">Notes (Optional)</Label>
            <Textarea
              id="rec-pay-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Confirmed in company bank statement"
            />
          </div>

          <DialogFooter className="pt-1">
            <Button type="submit" className="w-full cursor-pointer" disabled={submitting}>
              {submitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Settling Payment...
                </>
              ) : (
                "Record & Settle Payment"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
