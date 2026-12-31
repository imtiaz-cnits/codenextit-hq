"use client";

import { useState } from "react";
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

interface MethodFieldConfig {
  trxDisabled: boolean;
  trxLabel: string;
  trxPlaceholder: string;
  senderLabel: string;
  senderPlaceholder: string;
  notesPlaceholder: string;
}

function getMethodFieldConfig(method: PaymentMethod): MethodFieldConfig {
  switch (method) {
    case "CASH":
      return {
        trxDisabled: true,
        trxLabel: "Transaction ID / Ref (N/A)",
        trxPlaceholder: "Not required for cash payment",
        senderLabel: "Received By / Handover Note (Optional)",
        senderPlaceholder: "e.g. Received by Accounts Desk / Office cash box",
        notesPlaceholder: "e.g. Cash collected in person at office",
      };
    case "BANK_TRANSFER":
      return {
        trxDisabled: false,
        trxLabel: "Deposit Slip / Ref #",
        trxPlaceholder: "e.g. TXN-994821 / Slip #4021",
        senderLabel: "Bank Name & Account Number",
        senderPlaceholder: "e.g. Dutch-Bangla Bank · A/C 123.110.00456",
        notesPlaceholder: "e.g. Confirmed in company bank statement",
      };
    case "BKASH":
      return {
        trxDisabled: false,
        trxLabel: "bKash TrxID",
        trxPlaceholder: "e.g. BKH8A91X20",
        senderLabel: "Sender bKash Number",
        senderPlaceholder: "e.g. 01711-000000",
        notesPlaceholder: "e.g. Verified in bKash Merchant app",
      };
    case "NAGAD":
      return {
        trxDisabled: false,
        trxLabel: "Nagad TrxID",
        trxPlaceholder: "e.g. NGD72K9P14",
        senderLabel: "Sender Nagad Number",
        senderPlaceholder: "e.g. 01811-000000",
        notesPlaceholder: "e.g. Verified in Nagad Merchant app",
      };
    case "ROCKET":
      return {
        trxDisabled: false,
        trxLabel: "Rocket TrxID",
        trxPlaceholder: "e.g. RKT9048215",
        senderLabel: "Sender Rocket Number",
        senderPlaceholder: "e.g. 01711-000000-7",
        notesPlaceholder: "e.g. Verified in Rocket statement",
      };
    case "GATEWAY_ONLINE":
      return {
        trxDisabled: false,
        trxLabel: "Gateway Payment Ref",
        trxPlaceholder: "e.g. SSL-20261230-8812",
        senderLabel: "Card / Channel (Optional)",
        senderPlaceholder: "e.g. VISA •••• 4242 / SSLCommerz",
        notesPlaceholder: "e.g. Auto-captured via payment gateway",
      };
    default:
      return {
        trxDisabled: false,
        trxLabel: "Reference / Transaction ID",
        trxPlaceholder: "e.g. REF-001234",
        senderLabel: "Account / Channel (Optional)",
        senderPlaceholder: "e.g. Cheque #, Payoneer email, etc.",
        notesPlaceholder: "e.g. Verified by finance team",
      };
  }
}

interface RecordPaymentFormProps {
  target: RecordPaymentTarget;
  onCancel: () => void;
  onRecorded: () => void;
}

function RecordPaymentForm({ target, onCancel, onRecorded }: RecordPaymentFormProps) {
  const [amount, setAmount] = useState(() => String(target.dueAmount));
  const [method, setMethod] = useState<PaymentMethod>("BKASH");
  const [trxId, setTrxId] = useState("");
  const [senderAccount, setSenderAccount] = useState("");
  const [paidDate, setPaidDate] = useState(() => toLocalDateString(new Date()));
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const methodCfg = getMethodFieldConfig(method);

  const handleMethodChange = (next: PaymentMethod) => {
    setMethod(next);
    if (next === "CASH") {
      setTrxId("");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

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
        trxId: methodCfg.trxDisabled ? null : trxId.trim() || null,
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
      onCancel();
      onRecorded();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="rec-pay-amount">Amount ({target.currency}) *</Label>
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
          <Select
            value={method}
            onValueChange={(v) => handleMethodChange(v as PaymentMethod)}
          >
            <SelectTrigger id="rec-pay-method">
              <SelectValue placeholder="Payment method" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="BKASH">bKash</SelectItem>
              <SelectItem value="NAGAD">Nagad</SelectItem>
              <SelectItem value="ROCKET">Rocket</SelectItem>
              <SelectItem value="BANK_TRANSFER">Bank Transfer</SelectItem>
              <SelectItem value="CASH">Cash</SelectItem>
              <SelectItem value="GATEWAY_ONLINE">Online Gateway</SelectItem>
              <SelectItem value="OTHER">Other</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label
            htmlFor="rec-pay-trx"
            className={methodCfg.trxDisabled ? "text-muted-foreground" : undefined}
          >
            {methodCfg.trxLabel}
          </Label>
          <Input
            id="rec-pay-trx"
            value={trxId}
            disabled={methodCfg.trxDisabled}
            onChange={(e) => setTrxId(e.target.value)}
            placeholder={methodCfg.trxPlaceholder}
            className={
              methodCfg.trxDisabled
                ? "bg-muted/60 text-muted-foreground cursor-not-allowed opacity-70"
                : undefined
            }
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
        <Label htmlFor="rec-pay-sender">{methodCfg.senderLabel}</Label>
        <Input
          id="rec-pay-sender"
          value={senderAccount}
          onChange={(e) => setSenderAccount(e.target.value)}
          placeholder={methodCfg.senderPlaceholder}
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="rec-pay-notes">Notes (Optional)</Label>
        <Textarea
          id="rec-pay-notes"
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder={methodCfg.notesPlaceholder}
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
  );
}

export function RecordPaymentDialog({
  target,
  open,
  onOpenChange,
  onRecorded,
}: RecordPaymentDialogProps) {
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

        {open && target && (
          <RecordPaymentForm
            key={`${target.id}-${target.dueAmount}`}
            target={target}
            onCancel={() => onOpenChange(false)}
            onRecorded={onRecorded}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
