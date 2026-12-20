"use client";

import type { InvoiceStudioDraft } from "@/lib/invoice-templates";
import { EditableArea, EditableLine } from "./editable-field";

interface ReceiptPaperProps {
  draft: InvoiceStudioDraft;
  onChange: (patch: Partial<InvoiceStudioDraft>) => void;
}

export function ReceiptPaper({ draft, onChange }: ReceiptPaperProps) {
  const accent = draft.accentColor || "#6366F1";

  return (
    <div
      className="a4-paper-sheet relative flex flex-col bg-white text-slate-900 shadow-[0_24px_80px_-20px_rgba(15,23,42,0.35)] border border-slate-200 overflow-hidden select-text"
      style={{
        width: "210mm",
        minHeight: "297mm",
        fontFamily: "var(--font-secondary), var(--font-bengali), sans-serif",
      }}
    >
      {/* Full-Width Top Banner */}
      <div
        className="flex items-start justify-between px-[16mm] py-[10mm] text-white"
        style={{ backgroundColor: accent }}
      >
        <div className="pt-1">
          <EditableLine
            value={draft.companyDisplayName}
            onChange={(v) => onChange({ companyDisplayName: v })}
            ariaLabel="Company name"
            className="text-[22px] font-bold tracking-tight text-white py-0 focus:bg-white/15 focus:border-white/50 hover:border-white/40"
          />
        </div>
        <div className="text-right space-y-0.5 min-w-[200px]">
          <EditableLine
            value={draft.docHeading}
            onChange={(v) => onChange({ docHeading: v })}
            align="right"
            ariaLabel="Document heading"
            className="text-[28px] font-extrabold tracking-wide text-white py-0 leading-none focus:bg-white/15 focus:border-white/50 hover:border-white/40"
          />
          <EditableLine
            value={draft.receiptNumber}
            onChange={(v) => onChange({ receiptNumber: v })}
            placeholder="RCP-2026-0001"
            align="right"
            ariaLabel="Receipt number"
            className="text-[12px] font-medium text-white/95 py-0 placeholder:text-white/50 print:placeholder:text-transparent focus:bg-white/15 focus:border-white/50 hover:border-white/40"
          />
          <EditableLine
            value={draft.receiptStatus}
            onChange={(v) => onChange({ receiptStatus: v })}
            align="right"
            ariaLabel="Receipt status"
            className="text-[11px] font-semibold uppercase tracking-wider text-white/90 py-0 focus:bg-white/15 focus:border-white/50 hover:border-white/40"
          />
        </div>
      </div>

      {/* Main Content Body */}
      <div className="relative flex flex-col flex-1 px-[16mm] pt-[12mm] pb-[12mm]">
        {/* BILL TO & DETAILS Grid */}
        <div className="grid grid-cols-2 gap-10 mb-[10mm]">
          <div className="space-y-1">
            <EditableLine
              value={draft.toLabel}
              onChange={(v) => onChange({ toLabel: v })}
              ariaLabel="Bill To heading"
              className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-slate-500 py-0"
            />
            <EditableLine
              value={draft.clientName}
              onChange={(v) => onChange({ clientName: v })}
              placeholder="Client / Company Name"
              ariaLabel="Client company name"
              className="text-[14px] font-bold text-slate-900 py-0 placeholder:text-slate-300 print:placeholder:text-transparent"
            />
            <EditableLine
              value={draft.clientContact}
              onChange={(v) => onChange({ clientContact: v })}
              placeholder="Contact person (optional)"
              ariaLabel="Client contact person"
              className="text-[12.5px] text-slate-500 py-0 placeholder:text-slate-300 print:placeholder:text-transparent"
            />
            <EditableLine
              value={draft.clientPhone}
              onChange={(v) => onChange({ clientPhone: v })}
              placeholder="Phone number (optional)"
              ariaLabel="Client phone"
              className="text-[12.5px] text-slate-500 py-0 placeholder:text-slate-300 print:placeholder:text-transparent"
            />
            <EditableArea
              value={draft.clientAddress}
              onChange={(v) => onChange({ clientAddress: v })}
              ariaLabel="Client address"
              className="text-[12.5px] text-slate-500 py-0"
              rows={2}
            />
          </div>

          <div className="space-y-1.5">
            <EditableLine
              value={draft.detailsHeading}
              onChange={(v) => onChange({ detailsHeading: v })}
              ariaLabel="Details heading"
              className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-slate-500 py-0 mb-1"
            />
            <div className="flex items-center justify-between gap-2 text-[12px]">
              <EditableLine
                value={draft.receiptInvoiceLabel}
                onChange={(v) => onChange({ receiptInvoiceLabel: v })}
                ariaLabel="Invoice label"
                className="w-[110px] text-slate-500 py-0"
              />
              <EditableLine
                value={draft.invoiceNoValue}
                onChange={(v) => onChange({ invoiceNoValue: v })}
                align="right"
                ariaLabel="Invoice number"
                className="font-bold text-slate-900 py-0"
              />
            </div>
            <div className="flex items-center justify-between gap-2 text-[12px]">
              <EditableLine
                value={draft.receiptPaymentDateLabel}
                onChange={(v) => onChange({ receiptPaymentDateLabel: v })}
                ariaLabel="Payment date label"
                className="w-[110px] text-slate-500 py-0"
              />
              <EditableLine
                value={draft.receiptPaymentDateValue}
                onChange={(v) => onChange({ receiptPaymentDateValue: v })}
                align="right"
                ariaLabel="Payment date"
                className="font-bold text-slate-900 py-0"
              />
            </div>
            <div className="flex items-center justify-between gap-2 text-[12px]">
              <EditableLine
                value={draft.receiptMethodLabel}
                onChange={(v) => onChange({ receiptMethodLabel: v })}
                ariaLabel="Method label"
                className="w-[110px] text-slate-500 py-0"
              />
              <EditableLine
                value={draft.receiptMethodValue}
                onChange={(v) => onChange({ receiptMethodValue: v })}
                align="right"
                ariaLabel="Payment method"
                className="font-bold text-slate-900 py-0"
              />
            </div>
            <div className="flex items-center justify-between gap-2 text-[12px]">
              <EditableLine
                value={draft.receiptRefLabel}
                onChange={(v) => onChange({ receiptRefLabel: v })}
                ariaLabel="Reference label"
                className="w-[110px] text-slate-500 py-0"
              />
              <EditableLine
                value={draft.receiptRefValue}
                onChange={(v) => onChange({ receiptRefValue: v })}
                align="right"
                ariaLabel="Payment reference"
                className="font-bold text-slate-900 py-0"
              />
            </div>
          </div>
        </div>

        {/* Hero AMOUNT RECEIVED Card */}
        <div
          className="rounded-xl px-[9mm] py-[7mm] text-white space-y-1.5 mb-[10mm]"
          style={{ backgroundColor: accent }}
        >
          <EditableLine
            value={draft.amountReceivedLabel}
            onChange={(v) => onChange({ amountReceivedLabel: v })}
            ariaLabel="Amount received label"
            className="text-[11px] font-semibold uppercase tracking-[0.08em] text-white/90 py-0 focus:bg-white/15 focus:border-white/50 hover:border-white/40"
          />
          <EditableLine
            value={draft.amountReceivedValue}
            onChange={(v) => onChange({ amountReceivedValue: v })}
            placeholder="BDT 0.00"
            ariaLabel="Amount received value"
            className="text-[32px] font-extrabold tracking-tight text-white tabular-nums py-0 leading-tight placeholder:text-white/50 print:placeholder:text-transparent focus:bg-white/15 focus:border-white/50 hover:border-white/40"
          />
          <EditableLine
            value={draft.amountReceivedFor}
            onChange={(v) => onChange({ amountReceivedFor: v })}
            placeholder="for service / invoice title"
            ariaLabel="Amount received description"
            className="text-[12.5px] font-medium text-white/90 py-0 placeholder:text-white/50 print:placeholder:text-transparent focus:bg-white/15 focus:border-white/50 hover:border-white/40"
          />
        </div>

        {/* Summary & Acknowledgement Zone with Diagonal Watermark */}
        <div className="relative">
          {draft.showWatermark && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-[2mm] flex justify-center overflow-hidden z-0"
            >
              {draft.watermarkMode === "image" && draft.watermarkImageUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={draft.watermarkImageUrl}
                  alt=""
                  className="select-none object-contain max-h-[260px]"
                  style={{
                    opacity: draft.watermarkOpacity,
                    width: `${draft.watermarkSize * 0.55}%`,
                  }}
                />
              ) : draft.watermarkText.trim() ? (
                <span
                  className="font-black uppercase tracking-[0.06em] select-none rotate-[28deg]"
                  style={{
                    fontSize: `${Math.round(106 * (draft.watermarkSize / 100))}px`,
                    opacity: draft.watermarkOpacity,
                    color: "#16A34A",
                  }}
                >
                  {draft.watermarkText}
                </span>
              ) : null}
            </div>
          )}

          <div className="relative z-10 space-y-2 text-[12.5px]">
            <div className="flex items-center justify-between gap-2">
              <EditableLine
                value={draft.receiptTotalLabel}
                onChange={(v) => onChange({ receiptTotalLabel: v })}
                ariaLabel="Invoice total label"
                className="w-[200px] text-slate-500 py-0"
              />
              <EditableLine
                value={draft.receiptTotalValue}
                onChange={(v) => onChange({ receiptTotalValue: v })}
                align="right"
                ariaLabel="Invoice total value"
                className="font-bold text-slate-900 tabular-nums py-0"
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <EditableLine
                value={draft.receiptPaidLabel}
                onChange={(v) => onChange({ receiptPaidLabel: v })}
                ariaLabel="Total paid label"
                className="w-[200px] text-slate-500 py-0"
              />
              <EditableLine
                value={draft.receiptPaidValue}
                onChange={(v) => onChange({ receiptPaidValue: v })}
                align="right"
                ariaLabel="Total paid value"
                className="font-bold text-emerald-600 tabular-nums py-0"
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <EditableLine
                value={draft.receiptBalanceLabel}
                onChange={(v) => onChange({ receiptBalanceLabel: v })}
                ariaLabel="Outstanding balance label"
                className="w-[200px] text-slate-500 py-0"
              />
              <EditableLine
                value={draft.receiptBalanceValue}
                onChange={(v) => onChange({ receiptBalanceValue: v })}
                align="right"
                ariaLabel="Outstanding balance value"
                className="font-bold text-slate-900 tabular-nums py-0"
              />
            </div>

            <div className="pt-[8mm] space-y-1">
              <EditableLine
                value={draft.ackHeading}
                onChange={(v) => onChange({ ackHeading: v })}
                ariaLabel="Acknowledgement heading"
                className="text-[11px] font-bold uppercase tracking-[0.06em] text-slate-600 py-0"
              />
              <EditableArea
                value={draft.ackBody}
                onChange={(v) => onChange({ ackBody: v })}
                placeholder="We acknowledge receipt of the amount stated above..."
                ariaLabel="Acknowledgement body text"
                className="text-[12px] text-slate-800 py-0 leading-relaxed placeholder:text-slate-300 print:placeholder:text-transparent"
                rows={2}
              />
            </div>
          </div>
        </div>

        <div className="flex-1" />

        {/* Subtle Bottom Page Footer */}
        <div className="border-t border-slate-200 pt-3 flex items-center justify-end">
          <EditableLine
            value={draft.pageFooter}
            onChange={(v) => onChange({ pageFooter: v })}
            align="right"
            ariaLabel="Page footer"
            className="w-[100px] text-[11px] text-slate-500 py-0"
          />
        </div>
      </div>
    </div>
  );
}
