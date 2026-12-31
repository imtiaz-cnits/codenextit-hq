"use client";

import { Globe, Mail, MapPin, Phone, Receipt, ShieldCheck, User } from "lucide-react";
import type { InvoiceStudioDraft } from "@/lib/invoice-templates";
import { CodeNextIconMark, CodeNextInvoiceLogo } from "./codenext-logo";
import { EditableArea, EditableLine } from "./editable-field";

interface ReceiptPaperProps {
  draft: InvoiceStudioDraft;
  onChange: (patch: Partial<InvoiceStudioDraft>) => void;
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "").trim();
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return [79, 70, 229];
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ];
}

function isBrightHex(hex: string): boolean {
  const [r, g, b] = parseHexRgb(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.72;
}

function tintHex(hex: string, amountToWhite: number): string {
  const [r, g, b] = parseHexRgb(hex);
  const t = Math.min(1, Math.max(0, amountToWhite));
  const nr = Math.round(r + (255 - r) * t);
  const ng = Math.round(g + (255 - g) * t);
  const nb = Math.round(b + (255 - b) * t);
  return `rgb(${nr}, ${ng}, ${nb})`;
}

function hexToRgba(hex: string, alpha: number): string {
  const [r, g, b] = parseHexRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function ReceiptPaper({ draft, onChange }: ReceiptPaperProps) {
  const accent = draft.accentColor || "#4F46E5";
  const bright = isBrightHex(accent);
  const uiAccent = bright ? "#0F172A" : accent;
  const onBannerText = bright ? "#0F172A" : "#FFFFFF";

  const customGrad = draft.customGradient?.trim() || null;
  const headerGradient = customGrad
    ? customGrad
    : bright
      ? "#FFFFFF"
      : `linear-gradient(120deg, ${tintHex(accent, 0.06)} 0%, ${tintHex(accent, 0.2)} 56%, ${tintHex(accent, 0.34)} 100%)`;
  const footerGradient = customGrad
    ? customGrad
    : bright
      ? "linear-gradient(90deg, #F8FAFC 0%, #F1F5F9 100%)"
      : `linear-gradient(90deg, ${tintHex(accent, 0.06)} 0%, ${tintHex(accent, 0.22)} 100%)`;
  const softCardBg = bright
    ? "rgba(248, 250, 252, 0.72)"
    : `linear-gradient(155deg, ${hexToRgba(accent, 0.08)} 0%, rgba(255,255,255,0.68) 100%)`;
  const softBorder = bright ? "#CBD5E1" : tintHex(accent, 0.58);
  const lightBorder = bright ? "#E2E8F0" : tintHex(accent, 0.74);

  const statusUpper = (draft.receiptStatus || "PAID").trim().toUpperCase();
  const showPaidSeal =
    statusUpper.includes("PAID") ||
    statusUpper === "RECEIVED" ||
    statusUpper === "VERIFIED";

  return (
    <div
      className="a4-paper-sheet relative flex flex-col justify-between bg-white text-slate-900 shadow-[0_24px_80px_-20px_rgba(15,23,42,0.28)] border border-slate-200 overflow-hidden select-text"
      style={{
        width: "210mm",
        minHeight: "296mm",
        fontFamily: "var(--font-secondary), var(--font-bengali), sans-serif",
      }}
    >
      {/* Ultra-Light Ambient Gradient Wash Across Page */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage: bright
            ? "linear-gradient(180deg, #FFFFFF 0%, #F8FAFC 100%)"
            : `linear-gradient(135deg, ${tintHex(accent, 0.94)} 0%, #FFFFFF 45%, ${tintHex(accent, 0.95)} 100%)`,
        }}
      />

      {/* TOP SECTION: Smart-Contrast Header Banner (Matches Invoice Design) */}
      <div className="relative z-10">
        <div
          className="relative px-[14mm] pt-[8mm] pb-[7.5mm] print:px-[11mm] print:pt-[5mm] print:pb-[5mm] overflow-hidden"
          style={{
            background: headerGradient,
            color: onBannerText,
            borderBottom: bright ? "2px solid #E2E8F0" : undefined,
          }}
        >
          {!bright && (
            <svg
              aria-hidden="true"
              viewBox="0 0 800 180"
              className="pointer-events-none absolute inset-0 w-full h-full"
              preserveAspectRatio="none"
            >
              <polygon points="490,0 800,0 800,180 390,180" fill="#FFFFFF" fillOpacity="0.14" />
              <polygon points="615,0 800,0 800,115 560,115" fill="#FFFFFF" fillOpacity="0.12" />
              <polygon points="0,130 220,180 0,180" fill="#FFFFFF" fillOpacity="0.1" />
            </svg>
          )}

          <div className="relative z-10 flex items-center justify-between gap-6">
            <div className="flex items-center shrink-0">
              <CodeNextInvoiceLogo headerHex={accent} className="h-[32px] w-[258px] shrink-0" />
            </div>

            <div className="text-right space-y-0.5 w-[260px] shrink-0">
              <EditableLine
                value={draft.docHeading}
                onChange={(v) => onChange({ docHeading: v })}
                align="right"
                ariaLabel="Document heading"
                className={
                  bright
                    ? "a4-heading-font w-full text-[30px] font-black tracking-[0.06em] text-slate-900 py-0 leading-none"
                    : "a4-heading-font w-full text-[30px] font-black tracking-[0.06em] text-white py-0 leading-none focus:bg-white/20 hover:border-white/40"
                }
              />
              <EditableLine
                value={draft.receiptNumber}
                onChange={(v) => onChange({ receiptNumber: v })}
                placeholder="RCP-2026-0001"
                align="right"
                ariaLabel="Receipt number"
                className={
                  bright
                    ? "w-full text-[11.5px] font-semibold font-mono text-slate-600 py-0 placeholder:text-slate-300 print:placeholder:text-transparent"
                    : "w-full text-[11.5px] font-semibold font-mono text-white/95 py-0 placeholder:text-white/50 print:placeholder:text-transparent focus:bg-white/20 hover:border-white/40"
                }
              />
            </div>
          </div>
        </div>

        {/* Sub-bar matching Invoice Letterhead */}
        <div
          className="px-[14mm] py-2 border-b flex items-center justify-between gap-4 bg-white/75"
          style={{ borderColor: lightBorder }}
        >
          <div className="flex items-center gap-2 text-[10.5px] font-medium text-slate-600">
            <Globe className="h-3.5 w-3.5 shrink-0" style={{ color: uiAccent }} />
            <span>{draft.website}</span>
            <span className="opacity-40">•</span>
            <span className="uppercase tracking-[0.08em] text-[9.5px] font-bold text-slate-500">
              Official Payment Receipt
            </span>
          </div>
          <div className="flex items-center gap-2">
            <div
              className="rounded-full border px-2 py-0.5"
              style={{
                backgroundColor: showPaidSeal
                  ? "rgba(16, 185, 129, 0.14)"
                  : hexToRgba(uiAccent, 0.12),
                borderColor: showPaidSeal
                  ? "rgba(16, 185, 129, 0.35)"
                  : softBorder,
                color: showPaidSeal ? "#047857" : uiAccent,
              }}
            >
              <EditableLine
                value={draft.receiptStatus}
                onChange={(v) => onChange({ receiptStatus: v })}
                align="center"
                ariaLabel="Receipt status"
                className="w-[74px] text-[10px] font-bold uppercase tracking-wider leading-none py-0"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Body */}
      <div className="relative z-10 flex flex-col flex-1 px-[14mm] pt-[7mm] pb-[5mm] print:px-[11mm] print:pt-[4mm] print:pb-[2mm] gap-[6mm] print:gap-[3.5mm]">
        {/* Full-Height CN Watermark Behind Content */}
        {draft.showWatermark && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden z-0"
          >
            {draft.watermarkMode === "image" && draft.watermarkImageUrl ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={draft.watermarkImageUrl}
                alt=""
                className="select-none object-contain max-h-[300px]"
                style={{
                  opacity: draft.watermarkOpacity,
                  width: `${draft.watermarkSize * 0.6}%`,
                }}
              />
            ) : draft.watermarkMode === "logo" ? (
              <CodeNextIconMark
                accentColor={accent}
                className="select-none"
                style={{
                  opacity: draft.watermarkOpacity,
                  width: `${Math.round(280 * (draft.watermarkSize / 100))}px`,
                  height: `${Math.round(280 * (draft.watermarkSize / 100))}px`,
                }}
              />
            ) : draft.watermarkText.trim() ? (
              <span
                className="font-black uppercase tracking-[0.06em] select-none rotate-[28deg]"
                style={{
                  fontSize: `${Math.round(108 * (draft.watermarkSize / 100))}px`,
                  opacity: draft.watermarkOpacity,
                  color: "#16A34A",
                }}
              >
                {draft.watermarkText}
              </span>
            ) : null}
          </div>
        )}

        {/* BILL TO & PAYMENT DETAILS Cards (Matching Invoice Card Grid) */}
        <div className="relative z-10 grid grid-cols-2 gap-4">
          <div
            className="rounded-xl border px-4 py-3 space-y-1 shadow-[0_2px_10px_-6px_rgba(15,23,42,0.12)]"
            style={{ background: softCardBg, borderColor: softBorder }}
          >
            <div className="flex items-center gap-1.5 pb-1 mb-1 border-b" style={{ borderColor: lightBorder }}>
              <User className="h-3.5 w-3.5 shrink-0" style={{ color: uiAccent }} />
              <EditableLine
                value={draft.toLabel}
                onChange={(v) => onChange({ toLabel: v })}
                ariaLabel="Bill To heading"
                className="text-[10px] font-bold uppercase tracking-[0.08em] text-slate-600 py-0"
              />
            </div>
            <EditableLine
              value={draft.clientName}
              onChange={(v) => onChange({ clientName: v })}
              placeholder="Client / Company Name"
              ariaLabel="Client company name"
              className="a4-heading-font text-[13.5px] font-bold text-slate-900 py-0 placeholder:text-slate-300 print:placeholder:text-transparent"
            />
            <EditableLine
              value={draft.clientContact}
              onChange={(v) => onChange({ clientContact: v })}
              placeholder="Contact person (optional)"
              ariaLabel="Client contact person"
              className="text-[11.5px] text-slate-600 py-0 placeholder:text-slate-300 print:placeholder:text-transparent"
            />
            <EditableLine
              value={draft.clientPhone}
              onChange={(v) => onChange({ clientPhone: v })}
              placeholder="Phone number (optional)"
              ariaLabel="Client phone"
              className="text-[11.5px] text-slate-600 py-0 placeholder:text-slate-300 print:placeholder:text-transparent"
            />
            <EditableArea
              value={draft.clientAddress}
              onChange={(v) => onChange({ clientAddress: v })}
              ariaLabel="Client address"
              className="text-[11.5px] text-slate-600 py-0"
              rows={2}
            />
          </div>

          <div
            className="rounded-xl border px-4 py-3 space-y-1.5 shadow-[0_2px_10px_-6px_rgba(15,23,42,0.12)]"
            style={{ background: softCardBg, borderColor: softBorder }}
          >
            <div className="flex items-center gap-1.5 pb-1 mb-1 border-b" style={{ borderColor: lightBorder }}>
              <Receipt className="h-3.5 w-3.5 shrink-0" style={{ color: uiAccent }} />
              <EditableLine
                value={draft.detailsHeading}
                onChange={(v) => onChange({ detailsHeading: v })}
                ariaLabel="Details heading"
                className="text-[10px] font-bold uppercase tracking-[0.08em] text-slate-600 py-0"
              />
            </div>
            <div className="flex items-center justify-between gap-2 text-[11.5px]">
              <EditableLine
                value={draft.receiptInvoiceLabel}
                onChange={(v) => onChange({ receiptInvoiceLabel: v })}
                ariaLabel="Invoice label"
                className="w-[100px] text-slate-500 py-0"
              />
              <EditableLine
                value={draft.invoiceNoValue}
                onChange={(v) => onChange({ invoiceNoValue: v })}
                align="right"
                ariaLabel="Invoice number"
                className="font-mono font-bold text-slate-900 py-0"
              />
            </div>
            <div className="flex items-center justify-between gap-2 text-[11.5px]">
              <EditableLine
                value={draft.receiptPaymentDateLabel}
                onChange={(v) => onChange({ receiptPaymentDateLabel: v })}
                ariaLabel="Payment date label"
                className="w-[100px] text-slate-500 py-0"
              />
              <EditableLine
                value={draft.receiptPaymentDateValue}
                onChange={(v) => onChange({ receiptPaymentDateValue: v })}
                align="right"
                ariaLabel="Payment date"
                className="font-mono font-bold text-slate-900 py-0"
              />
            </div>
            <div className="flex items-center justify-between gap-2 text-[11.5px]">
              <EditableLine
                value={draft.receiptMethodLabel}
                onChange={(v) => onChange({ receiptMethodLabel: v })}
                ariaLabel="Method label"
                className="w-[100px] text-slate-500 py-0"
              />
              <EditableLine
                value={draft.receiptMethodValue}
                onChange={(v) => onChange({ receiptMethodValue: v })}
                align="right"
                ariaLabel="Payment method"
                className="font-bold text-slate-900 py-0"
              />
            </div>
            <div className="flex items-center justify-between gap-2 text-[11.5px]">
              <EditableLine
                value={draft.receiptRefLabel}
                onChange={(v) => onChange({ receiptRefLabel: v })}
                ariaLabel="Reference label"
                className="w-[100px] text-slate-500 py-0"
              />
              <EditableLine
                value={draft.receiptRefValue}
                onChange={(v) => onChange({ receiptRefValue: v })}
                align="right"
                ariaLabel="Payment reference"
                className="font-mono font-bold text-slate-900 py-0"
              />
            </div>
          </div>
        </div>

        {/* Hero AMOUNT RECEIVED Card */}
        <div
          className="relative z-10 overflow-hidden rounded-xl px-7 py-6 space-y-1.5 shadow-sm"
          style={{
            background: bright ? "#F8FAFC" : headerGradient,
            color: onBannerText,
            border: bright ? "1.5px solid #CBD5E1" : `1px solid ${tintHex(accent, 0.35)}`,
          }}
        >
          {!bright && (
            <svg
              aria-hidden="true"
              viewBox="0 0 600 120"
              className="pointer-events-none absolute inset-0 w-full h-full"
              preserveAspectRatio="none"
            >
              <polygon points="420,0 600,0 600,120 350,120" fill="#FFFFFF" fillOpacity="0.12" />
            </svg>
          )}
          <div className="relative z-10 space-y-1">
            <EditableLine
              value={draft.amountReceivedLabel}
              onChange={(v) => onChange({ amountReceivedLabel: v })}
              ariaLabel="Amount received label"
              className={
                bright
                  ? "text-[10.5px] font-bold uppercase tracking-[0.1em] text-slate-500 py-0"
                  : "text-[10.5px] font-bold uppercase tracking-[0.1em] text-white/90 py-0 focus:bg-white/15 focus:border-white/50 hover:border-white/40"
              }
            />
            <EditableLine
              value={draft.amountReceivedValue}
              onChange={(v) => onChange({ amountReceivedValue: v })}
              placeholder="BDT 0.00"
              ariaLabel="Amount received value"
              className={
                bright
                  ? "a4-heading-font text-[34px] font-black tracking-tight text-slate-900 tabular-nums py-0 leading-tight placeholder:text-slate-300 print:placeholder:text-transparent"
                  : "a4-heading-font text-[34px] font-black tracking-tight text-white tabular-nums py-0 leading-tight placeholder:text-white/50 print:placeholder:text-transparent focus:bg-white/15 focus:border-white/50 hover:border-white/40"
              }
            />
            <EditableLine
              value={draft.amountReceivedFor}
              onChange={(v) => onChange({ amountReceivedFor: v })}
              placeholder="for service / invoice title"
              ariaLabel="Amount received description"
              className={
                bright
                  ? "text-[12px] font-medium text-slate-600 py-0 placeholder:text-slate-300 print:placeholder:text-transparent"
                  : "text-[12px] font-medium text-white/90 py-0 placeholder:text-white/50 print:placeholder:text-transparent focus:bg-white/15 focus:border-white/50 hover:border-white/40"
              }
            />
          </div>
        </div>

        {/* Summary Card (Matches Invoice Totals Box) */}
        <div
          className="relative z-10 rounded-xl border px-5 py-4 space-y-2.5 shadow-[0_2px_10px_-6px_rgba(15,23,42,0.12)]"
          style={{ background: "rgba(255,255,255,0.72)", borderColor: softBorder }}
        >
          <div className="flex items-center justify-between gap-2 text-[12px]">
            <EditableLine
              value={draft.receiptTotalLabel}
              onChange={(v) => onChange({ receiptTotalLabel: v })}
              ariaLabel="Invoice total label"
              className="w-[210px] text-slate-600 py-0"
            />
            <EditableLine
              value={draft.receiptTotalValue}
              onChange={(v) => onChange({ receiptTotalValue: v })}
              align="right"
              ariaLabel="Invoice total value"
              className="font-mono font-bold text-slate-900 tabular-nums py-0"
            />
          </div>
          <div className="flex items-center justify-between gap-2 text-[12px]">
            <EditableLine
              value={draft.receiptPaidLabel}
              onChange={(v) => onChange({ receiptPaidLabel: v })}
              ariaLabel="Total paid label"
              className="w-[210px] text-slate-600 py-0"
            />
            <EditableLine
              value={draft.receiptPaidValue}
              onChange={(v) => onChange({ receiptPaidValue: v })}
              align="right"
              ariaLabel="Total paid value"
              className="font-mono font-bold text-emerald-600 tabular-nums py-0"
            />
          </div>
          <div
            className="flex items-center justify-between gap-2 text-[12.5px] pt-2 border-t border-dashed"
            style={{ borderColor: lightBorder }}
          >
            <EditableLine
              value={draft.receiptBalanceLabel}
              onChange={(v) => onChange({ receiptBalanceLabel: v })}
              ariaLabel="Outstanding balance label"
              className="a4-heading-font w-[210px] font-bold text-slate-800 py-0"
            />
            <EditableLine
              value={draft.receiptBalanceValue}
              onChange={(v) => onChange({ receiptBalanceValue: v })}
              align="right"
              ariaLabel="Outstanding balance value"
              className="font-mono font-black text-slate-900 tabular-nums py-0"
            />
          </div>
        </div>

        {/* Acknowledgement Card */}
        <div
          className="relative z-10 rounded-xl border px-5 py-3.5 space-y-1"
          style={{ background: softCardBg, borderColor: lightBorder }}
        >
          <EditableLine
            value={draft.ackHeading}
            onChange={(v) => onChange({ ackHeading: v })}
            ariaLabel="Acknowledgement heading"
            className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-slate-600 py-0"
          />
          <EditableArea
            value={draft.ackBody}
            onChange={(v) => onChange({ ackBody: v })}
            placeholder="We acknowledge receipt of the amount stated above..."
            ariaLabel="Acknowledgement body text"
            className="text-[12px] text-slate-700 py-0 leading-relaxed placeholder:text-slate-300 print:placeholder:text-transparent"
            rows={2}
          />
        </div>

        <div className="flex-1 min-h-[6mm]" />

        {/* Dynamic PAID + Payment Date Seal (Matches Invoice Letterhead Seal!) */}
        {showPaidSeal && (
          <div className="relative z-10 flex justify-center pb-2">
            <div
              className="-rotate-[7deg] rounded-2xl border-[2.5px] border-emerald-600/85 px-6 py-2.5 text-center shadow-sm select-none"
              style={{
                backgroundColor: "rgba(16, 185, 129, 0.06)",
                boxShadow:
                  "0 0 0 3px rgba(16, 185, 129, 0.12), inset 0 0 0 1px rgba(16, 185, 129, 0.25)",
              }}
            >
              <div className="flex items-center justify-center gap-1.5 text-emerald-700">
                <ShieldCheck className="h-5 w-5 stroke-[2.5]" />
                <span className="text-[22px] font-black tracking-[0.22em] leading-none">
                  PAID
                </span>
              </div>
              <div className="my-1 border-t border-dashed border-emerald-600/50" />
              <div className="text-[8.5px] font-bold uppercase tracking-[0.16em] text-emerald-700/80">
                Payment Date
              </div>
              <EditableLine
                value={draft.receiptPaymentDateValue || draft.paidDateValue || draft.dateValue}
                onChange={(v) =>
                  onChange({ receiptPaymentDateValue: v, paidDateValue: v })
                }
                placeholder="DD.MM.YYYY"
                align="center"
                ariaLabel="Payment date seal"
                className="w-[104px] text-[11px] font-mono font-bold text-emerald-800 py-0 leading-tight"
              />
            </div>
          </div>
        )}

        {/* Software-Generated Note + Page Footer */}
        <div
          className="relative z-10 border-t pt-2.5 pb-1 flex items-center justify-between gap-4"
          style={{ borderColor: lightBorder }}
        >
          <EditableLine
            value={
              (
                draft.footerNote ||
                "This invoice generated from software, doesn't need any sign or authorization."
              ).replace(/^-\s*/, "")
            }
            onChange={(v) => onChange({ footerNote: v.replace(/^-\s*/, "") })}
            ariaLabel="Receipt footer disclaimer"
            className="flex-1 text-[10px] font-bold text-slate-900 py-0"
          />
          <EditableLine
            value={draft.pageFooter}
            onChange={(v) => onChange({ pageFooter: v })}
            align="right"
            ariaLabel="Page footer"
            className="w-[74px] text-[10px] font-medium text-slate-500 py-0 shrink-0"
          />
        </div>
      </div>

      {/* Single-Line Soft Gradient Contact Footer Bar (Email, Phone & Address only — slightly larger) */}
      <div
        className="relative z-10 mt-auto px-[10mm] py-3 print:px-[8mm] print:py-2.5 text-[10.5px] font-medium flex items-center justify-center gap-3 whitespace-nowrap overflow-hidden"
        style={{
          background: footerGradient,
          color: onBannerText,
          borderTop: bright ? "1.5px solid #CBD5E1" : `2px solid ${tintHex(accent, 0.45)}`,
        }}
      >
        <span className="inline-flex items-center gap-1.5">
          <Mail className="h-3.5 w-3.5 shrink-0" />
          <span>{draft.email}</span>
        </span>
        <span className="opacity-45">|</span>
        <span className="inline-flex items-center gap-1.5">
          <Phone className="h-3.5 w-3.5 shrink-0" />
          <span>{draft.phone}</span>
        </span>
        <span className="opacity-45">|</span>
        <span className="inline-flex items-center gap-1.5">
          <MapPin className="h-3.5 w-3.5 shrink-0" />
          <span>{draft.address}</span>
        </span>
      </div>
    </div>
  );
}
