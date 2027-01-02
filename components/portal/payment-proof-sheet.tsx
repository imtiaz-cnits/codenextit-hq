"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, CreditCard, FileText, Loader2, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import type { PaymentMethod } from "@prisma/client";
import type { SerializedClientPortalInvoice } from "@/app/actions/invoices";
import { submitClientPaymentProof } from "@/app/actions/payments";
import { Button } from "@/components/ui/button";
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
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetSectionCard,
  SheetTitle,
} from "@/components/ui/sheet";
import { formatCurrency } from "@/lib/format";

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "application/pdf",
]);

interface UploadedProofState {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
}

interface PaymentProofSheetProps {
  invoice: SerializedClientPortalInvoice | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmitted: () => void;
}

export function PaymentProofSheet({
  invoice,
  open,
  onOpenChange,
  onSubmitted,
}: PaymentProofSheetProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("BKASH");
  const [trxId, setTrxId] = useState("");
  const [senderAccount, setSenderAccount] = useState("");
  const [notes, setNotes] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadedProof, setUploadedProof] = useState<UploadedProofState | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open || !invoice) return;
    setAmount(String(invoice.dueAmount));
    setMethod("BKASH");
    setTrxId("");
    setSenderAccount("");
    setNotes("");
    setUploadedProof(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, [open, invoice]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !invoice) return;

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      toast.error("Only PNG, JPG, WEBP images or PDF files are allowed.");
      e.target.value = "";
      return;
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      toast.error("File is too large. Maximum allowed size is 10 MB.");
      e.target.value = "";
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("scope", "PAYMENT_PROOF");
      formData.append("entityId", invoice.id);

      const res = await fetch("/api/files/upload", {
        method: "POST",
        credentials: "include",
        body: formData,
      });

      const body = (await res.json()) as Partial<UploadedProofState> & { error?: string };
      if (!res.ok || !body.id || !body.url) {
        toast.error(body.error ?? "Failed to upload payment slip.");
        return;
      }

      setUploadedProof({
        id: body.id,
        originalName: body.originalName ?? file.name,
        mimeType: body.mimeType ?? file.type,
        sizeBytes: body.sizeBytes ?? file.size,
        url: body.url,
      });
      toast.success("Payment proof file uploaded.");
    } catch (err: unknown) {
      console.error("Payment proof upload error:", err);
      toast.error("Upload failed. Please check your connection and try again.");
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invoice) return;

    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      toast.error("Enter a valid payment amount greater than 0.");
      return;
    }

    if (trxId.trim().length < 2) {
      toast.error("Please enter the transaction ID (TrxID) or bank reference.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitClientPaymentProof({
        invoiceId: invoice.id,
        amount: parsedAmount,
        method,
        trxId: trxId.trim(),
        senderAccount: senderAccount.trim() || null,
        proofFileId: uploadedProof?.id ?? null,
        notes: notes.trim() || null,
      });

      if (!res.ok) {
        toast.error(res.error);
        return;
      }

      toast.success(
        `Payment proof submitted for ${res.data.invoiceNumber}. Our billing team will verify it shortly.`
      );
      onOpenChange(false);
      onSubmitted();
    } finally {
      setSubmitting(false);
    }
  };

  const isPreviewImage = Boolean(uploadedProof?.mimeType.startsWith("image/"));

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex flex-col h-full p-0 w-full sm:max-w-2xl">
        <div className="relative overflow-hidden py-4 px-6 border-b border-primary/15 bg-gradient-to-br from-primary/[0.08] via-card/90 to-primary-glow/[0.05] shrink-0 pr-14">
          <SheetHeader>
            <SheetTitle>Submit Payment Proof</SheetTitle>
            <SheetDescription>
              {invoice
                ? `Invoice ${invoice.invoiceNumber} · ${invoice.title}`
                : "Upload your bKash, Nagad, or bank transfer receipt for verification."}
            </SheetDescription>
          </SheetHeader>
        </div>

        <form className="flex flex-col flex-1 min-h-0" onSubmit={handleSubmit}>
          <div className="flex-1 overflow-y-auto p-[10px] sm:p-4 space-y-[10px] sm:space-y-3.5">
            <SheetSectionCard icon={<CreditCard />} title="Payment Details">
              {invoice && (
                <div className="rounded-xl border border-primary/20 bg-primary/5 p-3.5 grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <p className="text-muted-foreground">Invoice Total</p>
                    <p className="font-mono font-semibold text-sm mt-0.5">
                      {formatCurrency(invoice.totalAmount, invoice.currency)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-muted-foreground">Remaining Balance</p>
                    <p className="font-mono font-bold text-sm text-primary mt-0.5">
                      {formatCurrency(invoice.dueAmount, invoice.currency)}
                    </p>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="proof-amount">Amount Paid ({invoice?.currency ?? "BDT"}) *</Label>
                  <Input
                    id="proof-amount"
                    type="number"
                    min="1"
                    step="0.01"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="e.g. 15000"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="proof-method">Payment Method *</Label>
                  <Select value={method} onValueChange={(v) => setMethod(v as PaymentMethod)}>
                    <SelectTrigger id="proof-method">
                      <SelectValue placeholder="Select method" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="BKASH">bKash</SelectItem>
                      <SelectItem value="NAGAD">Nagad</SelectItem>
                      <SelectItem value="ROCKET">Rocket</SelectItem>
                      <SelectItem value="BANK_TRANSFER">Bank Transfer</SelectItem>
                      <SelectItem value="OTHER">Other</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="proof-trx">Transaction ID (TrxID) *</Label>
                  <Input
                    id="proof-trx"
                    required
                    value={trxId}
                    onChange={(e) => setTrxId(e.target.value)}
                    placeholder="e.g. BKH9X81A22"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="proof-sender">Sender Number / Account</Label>
                  <Input
                    id="proof-sender"
                    value={senderAccount}
                    onChange={(e) => setSenderAccount(e.target.value)}
                    placeholder="e.g. 01711-000000"
                  />
                </div>
              </div>
            </SheetSectionCard>

            {/* Proof Slip Uploader */}
            <SheetSectionCard icon={<Upload />} title="Receipt Slip & Notes">
              <div className="space-y-2">
                <Label htmlFor="proof-file">Payment Slip / Screenshot (PNG, JPG, WEBP, PDF · Max 10 MB)</Label>
                <Input
                  ref={fileInputRef}
                  id="proof-file"
                  type="file"
                  accept="image/png,image/jpeg,image/webp,application/pdf"
                  onChange={(e) => void handleFileChange(e)}
                  disabled={uploading}
                  placeholder="Choose receipt screenshot or PDF"
                  className="cursor-pointer file:mr-3 file:rounded-md file:border-0 file:bg-primary/10 file:px-3 file:py-1 file:text-xs file:font-semibold file:text-primary"
                />

                {uploading && (
                  <div className="rounded-xl border border-border/60 bg-muted/30 p-3 flex items-center gap-2 text-xs text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin text-primary" />
                    <span>Uploading receipt file securely...</span>
                  </div>
                )}

                {uploadedProof && !uploading && (
                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        {isPreviewImage ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                        ) : (
                          <FileText className="h-4 w-4 text-emerald-600 shrink-0" />
                        )}
                        <span className="font-medium truncate">{uploadedProof.originalName}</span>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-destructive shrink-0 cursor-pointer"
                        onClick={() => {
                          setUploadedProof(null);
                          if (fileInputRef.current) fileInputRef.current.value = "";
                        }}
                        aria-label="Remove uploaded file"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                    {isPreviewImage && (
                      <div className="rounded-lg overflow-hidden border border-border bg-background flex justify-center">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={uploadedProof.url}
                          alt="Uploaded payment slip preview"
                          className="max-h-40 w-auto object-contain"
                        />
                      </div>
                    )}
                  </div>
                )}

                {!uploadedProof && !uploading && (
                  <div className="rounded-xl border border-dashed border-border p-3 text-center text-xs text-muted-foreground flex items-center justify-center gap-1.5">
                    <Upload className="h-3.5 w-3.5" />
                    <span>Attach a screenshot or deposit slip for faster verification.</span>
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="proof-notes">Additional Notes (Optional)</Label>
                <Textarea
                  id="proof-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Sent from personal bKash account; partial installment payment"
                />
              </div>
            </SheetSectionCard>
          </div>

          <div className="py-3.5 px-6 border-t border-primary/15 shrink-0 bg-muted/20 backdrop-blur-sm">
            <SheetFooter>
              <Button
                type="submit"
                className="w-full shadow-elegant gradient-primary cursor-pointer"
                disabled={submitting || uploading}
              >
                {submitting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Submitting Proof...
                  </>
                ) : (
                  "Submit Payment Proof for Verification"
                )}
              </Button>
            </SheetFooter>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
