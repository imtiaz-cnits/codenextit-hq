"use client";

import { useState } from "react";
import {
  Briefcase,
  Building2,
  CheckCircle2,
  FileText,
  Globe,
  Info,
  Mail,
  MapPin,
  Phone,
  Plus,
  RefreshCw,
  Trash2,
  User,
} from "lucide-react";
import {
  amountToWords,
  formatReceiptCurrency,
  formatSlashAmount,
  type InvoiceStudioDraft,
  type StudioLineRow,
} from "@/lib/invoice-templates";
import { EditableArea, EditableLine } from "./editable-field";

interface LetterheadInvoicePaperProps {
  draft: InvoiceStudioDraft;
  currency: string;
  logoUrl?: string | null;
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
  if (!/^[0-9a-fA-F]{6}$/.test(full)) {
    return [6, 182, 212];
  }
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ];
}

function hexToRgba(hex: string, alpha: number): string {
  const [r, g, b] = parseHexRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Mixes a hex color with pure white (0 = original, 1 = pure white). */
function tintHex(hex: string, whiteRatio: number): string {
  const [r, g, b] = parseHexRgb(hex);
  const w = Math.max(0, Math.min(1, whiteRatio));
  const nr = Math.round(r + (255 - r) * w);
  const ng = Math.round(g + (255 - g) * w);
  const nb = Math.round(b + (255 - b) * w);
  return `rgb(${nr}, ${ng}, ${nb})`;
}

/** Lightness-aware text color so even very bright pastel user picks remain crisp. */
function isBrightColor(hex: string): boolean {
  const [r, g, b] = parseHexRgb(hex);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.68;
}

function isDateLikeSerial(val: string | undefined): boolean {
  if (!val) return true;
  return /\d{2}[./-]\d{2}[./-]\d{2,4}|\b(19|20)\d{2}\b/.test(val.trim());
}

function AmountCell({
  value,
  currency,
  onCommit,
  className,
  formatMode = "slash",
}: {
  value: number;
  currency: string;
  onCommit: (next: number) => void;
  className?: string;
  formatMode?: "slash" | "code";
}) {
  const [editing, setEditing] = useState(false);
  const [raw, setRaw] = useState(String(value));

  if (editing) {
    return (
      <input
        type="number"
        step="0.01"
        autoFocus
        value={raw}
        onChange={(e) => setRaw(e.target.value)}
        onBlur={() => {
          setEditing(false);
          const parsed = Number(raw);
          onCommit(Number.isFinite(parsed) ? parsed : 0);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            (e.target as HTMLInputElement).blur();
          }
        }}
        aria-label="Edit amount"
        className={`a4-editable-input w-full text-right bg-slate-900/10 border border-slate-400 rounded-sm px-1 focus:outline-none ${className ?? ""}`}
      />
    );
  }

  return (
    <button
      type="button"
      onClick={() => {
        setRaw(String(value));
        setEditing(true);
      }}
      title="Click to edit amount"
      className={`w-full text-right cursor-text rounded-sm px-1 -mx-1 border border-transparent hover:border-dashed hover:border-slate-400/70 transition-colors ${className ?? ""}`}
    >
      {formatMode === "code"
        ? formatReceiptCurrency(value, currency)
        : formatSlashAmount(value, currency)}
    </button>
  );
}

/** Deterministic crisp SVG QR-style verification mark (no external requests) */
function VerificationQrSvg({ accent }: { accent: string }) {
  const cells = [
    1, 1, 1, 1, 1, 0, 1, 0, 1, 1, 1, 1, 1,
    1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 1,
    1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1,
    1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1,
    1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1,
    0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 1, 0,
    1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 0, 1,
    0, 1, 0, 1, 1, 0, 0, 1, 0, 1, 1, 0, 0,
    1, 1, 1, 1, 1, 0, 1, 0, 1, 0, 0, 1, 1,
    1, 0, 0, 0, 1, 0, 0, 1, 1, 1, 0, 0, 1,
    1, 0, 1, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0,
    1, 0, 0, 0, 1, 0, 1, 0, 1, 1, 0, 1, 1,
    1, 1, 1, 1, 1, 0, 0, 1, 0, 1, 1, 0, 1,
  ];
  return (
    <svg viewBox="0 0 13 13" className="h-[46px] w-[46px] shrink-0" aria-hidden="true">
      <rect width="13" height="13" fill="#ffffff" />
      {cells.map((filled, idx) =>
        filled ? (
          <rect
            key={idx}
            x={idx % 13}
            y={Math.floor(idx / 13)}
            width="0.96"
            height="0.96"
            fill={idx === 60 || idx === 78 || idx === 110 ? accent : "#334155"}
          />
        ) : null
      )}
    </svg>
  );
}

export function LetterheadInvoicePaper({
  draft,
  currency,
  logoUrl = null,
  onChange,
}: LetterheadInvoicePaperProps) {
  const accent = draft.accentColor || "#06B6D4";
  const bright = isBrightColor(accent);
  const onBannerText = bright ? "#0F172A" : "#FFFFFF";
  const onBannerSub = bright ? "rgba(15, 23, 42, 0.78)" : "rgba(255, 255, 255, 0.88)";
  const headerGradient = `linear-gradient(120deg, ${tintHex(accent, 0.08)} 0%, ${tintHex(accent, 0.22)} 56%, ${tintHex(accent, 0.36)} 100%)`;
  const tableHeaderGradient = `linear-gradient(90deg, ${tintHex(accent, 0.05)} 0%, ${tintHex(accent, 0.22)} 100%)`;
  const footerGradient = `linear-gradient(90deg, ${tintHex(accent, 0.08)} 0%, ${tintHex(accent, 0.24)} 100%)`;
  const softCardGradient = `linear-gradient(155deg, ${tintHex(accent, 0.9)} 0%, #FFFFFF 100%)`;
  const softBorder = tintHex(accent, 0.55);

  const rowsTotal = draft.rows.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
  const grandTotal = Math.max(0, rowsTotal + (Number(draft.discountTaxValue) || 0));
  const balance = Math.max(0, grandTotal - (Number(draft.paidAmountValue) || 0));
  const isPaid = balance <= 0 && grandTotal > 0;

  const updateRow = (id: string, patch: Partial<StudioLineRow>) => {
    onChange({
      rows: draft.rows.map((row) => (row.id === id ? { ...row, ...patch } : row)),
    });
  };

  const addRow = () => {
    const nextIdx = String(draft.rows.length + 1).padStart(2, "0");
    onChange({
      rows: [
        ...draft.rows,
        {
          id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          slOrDate: nextIdx,
          title: "New Service / Item",
          description: "Enter service details or scope description here.",
          note: "",
          serviceType: "IT SERVICE",
          amount: 0,
        },
      ],
    });
  };

  const removeRow = (id: string) => {
    if (draft.rows.length <= 1) return;
    onChange({
      rows: draft.rows.filter((r) => r.id !== id),
    });
  };

  const recalcInWords = () => {
    onChange({
      inWordsValue: amountToWords(grandTotal, currency),
    });
  };

  const statusUpper = (draft.statusValue || (isPaid ? "PAID" : "UNPAID")).toUpperCase();
  const statusPillBg =
    statusUpper === "PAID"
      ? "rgba(16, 185, 129, 0.14)"
      : statusUpper === "OVERDUE"
        ? "rgba(244, 63, 94, 0.14)"
        : statusUpper === "PARTIAL"
          ? "rgba(245, 158, 11, 0.16)"
          : hexToRgba(accent, 0.14);
  const statusPillFg =
    statusUpper === "PAID"
      ? "#047857"
      : statusUpper === "OVERDUE"
        ? "#BE123C"
        : statusUpper === "PARTIAL"
          ? "#B45309"
          : accent;

  return (
    <div
      className="a4-paper-sheet relative flex flex-col justify-between bg-white text-slate-900 shadow-[0_24px_80px_-20px_rgba(15,23,42,0.28)] border border-slate-200 overflow-hidden select-text"
      style={{
        width: "210mm",
        minHeight: "296mm",
        fontFamily: "var(--font-secondary), var(--font-bengali), sans-serif",
      }}
    >
      {/* Ultra-Light Ambient Gradient Wash Across Page (No Fixed Dark/Black) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage: `linear-gradient(135deg, ${tintHex(accent, 0.94)} 0%, #FFFFFF 42%, ${tintHex(accent, 0.95)} 100%)`,
        }}
      />

      {/* TOP SECTION: Light Luminous Chosen-Color Header Banner */}
      <div className="relative z-10">
        <div
          className="relative px-[14mm] pt-[9mm] pb-[11mm] overflow-hidden"
          style={{
            background: headerGradient,
            color: onBannerText,
          }}
        >
          {/* Soft White Translucent Geometric Accents */}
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

          <div className="relative z-10 flex items-start justify-between gap-6">
            {/* Official CodeNext IT Logo Lockup */}
            <div className="flex items-center gap-3.5">
              {logoUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={logoUrl}
                  alt={draft.companyDisplayName}
                  className="h-[52px] w-[52px] shrink-0 rounded-xl bg-white object-contain p-1 shadow-md"
                />
              ) : (
                <div
                  className="relative flex h-[54px] w-[54px] shrink-0 items-center justify-center rounded-full border-[3px] border-white bg-white shadow-md"
                >
                  <span
                    className="font-black text-[20px] tracking-tighter leading-none select-none"
                    style={{ color: accent }}
                  >
                    CN
                  </span>
                </div>
              )}
              <div
                className="h-[44px] w-[2px] rounded-full"
                style={{ backgroundColor: bright ? accent : "rgba(255,255,255,0.65)" }}
              />
              <div className="space-y-0.5">
                <div className="flex items-center gap-1.5">
                  <EditableLine
                    value={draft.companyLead}
                    onChange={(v) => onChange({ companyLead: v })}
                    ariaLabel="Company name lead"
                    className="w-[78px] text-[24px] font-black tracking-tight py-0 leading-none focus:bg-white/20 hover:border-white/40"
                    placeholder="CODE"
                  />
                  <EditableLine
                    value={draft.companyMid}
                    onChange={(v) => onChange({ companyMid: v })}
                    ariaLabel="Company name middle"
                    className="w-[72px] text-[24px] font-extrabold tracking-tight py-0 leading-none focus:bg-white/20 hover:border-white/40"
                    placeholder="NEXT"
                  />
                  <span
                    className="inline-flex items-center justify-center rounded-[4px] border px-1.5 py-0.5 text-[11px] font-black leading-none"
                    style={{
                      borderColor: bright ? accent : "rgba(255,255,255,0.75)",
                      backgroundColor: bright ? hexToRgba(accent, 0.15) : "rgba(255,255,255,0.2)",
                      color: onBannerText,
                    }}
                  >
                    {draft.companySuffix}
                  </span>
                </div>
                <EditableLine
                  value={draft.tagline}
                  onChange={(v) => onChange({ tagline: v })}
                  ariaLabel="Company tagline"
                  className="w-[240px] text-[11px] font-medium py-0 focus:bg-white/20 hover:border-white/40"
                />
                <span className="sr-only">{onBannerSub}</span>
              </div>
            </div>

            {/* Right Heading */}
            <div className="text-right pt-0.5">
              <EditableLine
                value={draft.docHeading}
                onChange={(v) => onChange({ docHeading: v })}
                align="right"
                ariaLabel="Document heading"
                className="w-[200px] text-[34px] font-black tracking-[0.06em] py-0 leading-none focus:bg-white/20 hover:border-white/40"
              />
            </div>
          </div>

          {/* Crisp Accent Bottom Stripe */}
          <div
            aria-hidden="true"
            className="absolute bottom-0 left-0 right-0 h-[4px]"
            style={{
              background: `linear-gradient(90deg, ${tintHex(accent, 0.5)} 0%, ${accent} 50%, ${tintHex(accent, 0.5)} 100%)`,
            }}
          />
        </div>

        {/* Website Bar (Left) + Soft Light Floating Metadata Card (Right) */}
        <div className="relative px-[14mm] flex items-start justify-between gap-4 -mt-[7mm] mb-[3.5mm]">
          <div className="pt-[10mm] flex items-center gap-2 text-[12px] font-medium text-slate-700">
            <Globe className="h-3.5 w-3.5 shrink-0" style={{ color: accent }} />
            <EditableLine
              value={draft.website}
              onChange={(v) => onChange({ website: v })}
              ariaLabel="Company website"
              className="w-[220px] text-[12px] font-semibold text-slate-800 py-0"
            />
          </div>

          {/* Floating Light Tinted Metadata Card */}
          <div
            className="w-[240px] rounded-xl px-3.5 py-2.5 shadow-[0_12px_28px_-12px_rgba(15,23,42,0.18)] border space-y-1 text-[11px]"
            style={{
              background: softCardGradient,
              borderColor: softBorder,
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 font-medium shrink-0">{draft.invoiceNoLabel}</span>
              <EditableLine
                value={draft.invoiceNoValue}
                onChange={(v) => onChange({ invoiceNoValue: v })}
                placeholder="INV-2026-0001"
                align="right"
                ariaLabel="Invoice number"
                className="font-mono font-bold text-slate-900 py-0 placeholder:text-slate-300 print:placeholder:text-transparent"
              />
            </div>
            {draft.showDateLine && (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 font-medium shrink-0">{draft.dateLabel}</span>
                  <EditableLine
                    value={draft.dateValue}
                    onChange={(v) => onChange({ dateValue: v })}
                    placeholder="DD.MM.YYYY"
                    align="right"
                    ariaLabel="Issue date"
                    className="font-mono font-semibold text-slate-800 py-0 placeholder:text-slate-300 print:placeholder:text-transparent"
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 font-medium shrink-0">{draft.dueDateLabel}</span>
                  <EditableLine
                    value={draft.dueDateValue}
                    onChange={(v) => onChange({ dueDateValue: v })}
                    placeholder="DD.MM.YYYY"
                    align="right"
                    ariaLabel="Due date"
                    className="font-mono font-semibold text-slate-800 py-0 placeholder:text-slate-300 print:placeholder:text-transparent"
                  />
                </div>
              </>
            )}
            <div
              className="flex items-center justify-between gap-2 pt-1 border-t"
              style={{ borderColor: tintHex(accent, 0.78) }}
            >
              <span className="text-slate-500 font-medium shrink-0">{draft.statusLabel}</span>
              <span
                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider"
                style={{
                  backgroundColor: statusPillBg,
                  color: statusPillFg,
                  border: `1px solid ${hexToRgba(statusPillFg, 0.35)}`,
                }}
              >
                <CheckCircle2 className="h-2.5 w-2.5 shrink-0" />
                <EditableLine
                  value={draft.statusValue}
                  onChange={(v) => onChange({ statusValue: v })}
                  align="center"
                  ariaLabel="Invoice status"
                  className="w-[54px] text-[10px] font-bold uppercase py-0"
                />
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* MAIN BODY */}
      <div className="relative z-10 flex flex-col flex-1 px-[14mm] pb-[4mm] space-y-3">
        {/* Subject / Project Highlight Banner */}
        <div
          className="rounded-xl border px-3.5 py-2 shadow-sm"
          style={{
            background: `linear-gradient(90deg, ${tintHex(accent, 0.9)} 0%, #FFFFFF 100%)`,
            borderColor: tintHex(accent, 0.72),
            borderLeftWidth: "4px",
            borderLeftColor: accent,
          }}
        >
          <div className="flex items-center gap-2">
            <FileText className="h-3.5 w-3.5 shrink-0" style={{ color: accent }} />
            <EditableLine
              value={draft.subjectBannerTitle}
              onChange={(v) => onChange({ subjectBannerTitle: v })}
              ariaLabel="Invoice subject title"
              className="text-[12px] font-extrabold uppercase tracking-[0.04em] text-slate-900 py-0"
            />
          </div>
          <EditableLine
            value={draft.subjectBannerTags}
            onChange={(v) => onChange({ subjectBannerTags: v })}
            placeholder="[Domain & Hosting]  [Software Development]  [Bulk SMS]  [Maintenance]"
            ariaLabel="Subject category tags"
            className="text-[10px] font-medium text-slate-500 mt-0.5 pl-5 py-0 placeholder:text-slate-300 print:placeholder:text-transparent"
          />
        </div>

        {/* Two Side-by-Side Info Cards: BILL TO | ISSUED BY */}
        <div className="grid grid-cols-2 gap-3.5">
          {/* BILL TO / CUSTOMER */}
          <div
            className="rounded-xl border bg-white/95 shadow-sm overflow-hidden"
            style={{ borderColor: tintHex(accent, 0.72) }}
          >
            <div
              className="flex items-center gap-1.5 border-b px-3 py-1.5"
              style={{
                background: tintHex(accent, 0.9),
                borderColor: tintHex(accent, 0.72),
              }}
            >
              <User className="h-3 w-3 shrink-0" style={{ color: accent }} />
              <EditableLine
                value={draft.toLabel}
                onChange={(v) => onChange({ toLabel: v })}
                ariaLabel="Bill To heading"
                className="text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-800 py-0"
              />
            </div>
            <div className="px-3 py-2 space-y-1 text-[11px]">
              <EditableLine
                value={draft.clientName}
                onChange={(v) => onChange({ clientName: v })}
                placeholder="Client / Company Name"
                ariaLabel="Client name"
                className="text-[13px] font-bold text-slate-900 py-0 placeholder:text-slate-300 print:placeholder:text-transparent"
              />
              <div className="flex items-start gap-1.5 text-slate-600">
                <Building2 className="h-3 w-3 mt-0.5 shrink-0" style={{ color: accent }} />
                <EditableArea
                  value={draft.clientAddress}
                  onChange={(v) => onChange({ clientAddress: v })}
                  placeholder="Client street address, city..."
                  ariaLabel="Client address"
                  className="text-[10.5px] text-slate-600 py-0 placeholder:text-slate-300 print:placeholder:text-transparent"
                  rows={1}
                />
              </div>
              <div className="flex items-center gap-1.5 text-slate-600">
                <Phone className="h-3 w-3 shrink-0" style={{ color: accent }} />
                <EditableLine
                  value={draft.clientMetaLine}
                  onChange={(v) => onChange({ clientMetaLine: v })}
                  placeholder="Client ID / Phone number"
                  ariaLabel="Client contact meta"
                  className="text-[10.5px] text-slate-600 py-0 placeholder:text-slate-300 print:placeholder:text-transparent"
                />
              </div>
              <div className="flex items-center gap-1.5 text-slate-600">
                <Info className="h-3 w-3 shrink-0" style={{ color: accent }} />
                <EditableLine
                  value={draft.clientRefLine}
                  onChange={(v) => onChange({ clientRefLine: v })}
                  placeholder="Subject Reference: Custom IT Solutions"
                  ariaLabel="Subject reference"
                  className="text-[10.5px] text-slate-600 py-0 placeholder:text-slate-300 print:placeholder:text-transparent"
                />
              </div>
            </div>
          </div>

          {/* ISSUED BY / SERVICE PROVIDER */}
          <div
            className="rounded-xl border bg-white/95 shadow-sm overflow-hidden"
            style={{ borderColor: tintHex(accent, 0.72) }}
          >
            <div
              className="flex items-center gap-1.5 border-b px-3 py-1.5"
              style={{
                background: tintHex(accent, 0.9),
                borderColor: tintHex(accent, 0.72),
              }}
            >
              <Briefcase className="h-3 w-3 shrink-0" style={{ color: accent }} />
              <EditableLine
                value={draft.issuedByHeading}
                onChange={(v) => onChange({ issuedByHeading: v })}
                ariaLabel="Issued By heading"
                className="text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-800 py-0"
              />
            </div>
            <div className="px-3 py-2 space-y-1 text-[11px]">
              <EditableLine
                value={draft.companyDisplayName}
                onChange={(v) => onChange({ companyDisplayName: v })}
                ariaLabel="Provider company name"
                className="text-[13px] font-bold text-slate-900 py-0"
              />
              <div className="flex items-start gap-1.5 text-slate-600">
                <MapPin className="h-3 w-3 mt-0.5 shrink-0" style={{ color: accent }} />
                <EditableArea
                  value={draft.address}
                  onChange={(v) => onChange({ address: v })}
                  ariaLabel="Provider address"
                  className="text-[10.5px] text-slate-600 py-0"
                  rows={1}
                />
              </div>
              <div className="flex items-center gap-1.5 text-slate-600">
                <Mail className="h-3 w-3 shrink-0" style={{ color: accent }} />
                <EditableLine
                  value={draft.email}
                  onChange={(v) => onChange({ email: v })}
                  ariaLabel="Provider email"
                  className="text-[10.5px] text-slate-600 py-0"
                />
              </div>
              <div className="flex items-center gap-1.5 text-slate-600">
                <Phone className="h-3 w-3 shrink-0" style={{ color: accent }} />
                <EditableLine
                  value={draft.phone}
                  onChange={(v) => onChange({ phone: v })}
                  ariaLabel="Provider phone"
                  className="text-[10.5px] text-slate-600 py-0"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Modern Rounded Table + Watermark Overlay */}
        <div className="relative">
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
                  className="select-none object-contain max-w-full max-h-full"
                  style={{
                    opacity: draft.watermarkOpacity,
                    width: `${draft.watermarkSize * 0.6}%`,
                  }}
                />
              ) : draft.watermarkText.trim() ? (
                <div
                  className="text-center font-black uppercase tracking-[0.06em] select-none leading-[0.95] -rotate-[12deg] max-w-[90%]"
                  style={{
                    fontSize: `${Math.round(48 * (draft.watermarkSize / 100))}px`,
                    opacity: draft.watermarkOpacity,
                    color: accent,
                  }}
                >
                  {draft.watermarkText}
                </div>
              ) : null}
            </div>
          )}

          <div
            className="relative z-10 rounded-xl border bg-white/95 shadow-sm overflow-hidden"
            style={{ borderColor: tintHex(accent, 0.65) }}
          >
            <table className="w-full border-collapse text-[11.5px]">
              <thead>
                <tr
                  style={{
                    background: tableHeaderGradient,
                    color: onBannerText,
                  }}
                >
                  <th className="w-[7%] py-2.5 px-2.5 text-center text-[10.5px] font-bold uppercase tracking-wider border-r border-white/25">
                    <EditableLine
                      value={draft.slColumnLabel}
                      onChange={(v) => onChange({ slColumnLabel: v })}
                      align="center"
                      ariaLabel="SL column heading"
                      className="font-bold py-0 focus:bg-white/20 hover:border-white/40"
                    />
                  </th>
                  <th className="w-[43%] py-2.5 px-3 text-left text-[10.5px] font-bold uppercase tracking-wider border-r border-white/25">
                    <EditableLine
                      value={draft.descColumnLabel}
                      onChange={(v) => onChange({ descColumnLabel: v })}
                      ariaLabel="Description column heading"
                      className="font-bold py-0 focus:bg-white/20 hover:border-white/40"
                    />
                  </th>
                  <th className="w-[18%] py-2.5 px-2 text-center text-[10.5px] font-bold uppercase tracking-wider border-r border-white/25">
                    <EditableLine
                      value={draft.serviceTypeColumnLabel}
                      onChange={(v) => onChange({ serviceTypeColumnLabel: v })}
                      align="center"
                      ariaLabel="Service type column heading"
                      className="font-bold py-0 focus:bg-white/20 hover:border-white/40"
                    />
                  </th>
                  <th className="w-[16%] py-2.5 px-2.5 text-right text-[10.5px] font-bold uppercase tracking-wider border-r border-white/25">
                    <EditableLine
                      value={draft.priceColumnLabel}
                      onChange={(v) => onChange({ priceColumnLabel: v })}
                      align="right"
                      ariaLabel="Price column heading"
                      className="font-bold py-0 focus:bg-white/20 hover:border-white/40"
                    />
                  </th>
                  <th className="w-[16%] py-2.5 px-3 text-right text-[10.5px] font-bold uppercase tracking-wider">
                    <EditableLine
                      value={draft.totalColumnLabel}
                      onChange={(v) => onChange({ totalColumnLabel: v })}
                      align="right"
                      ariaLabel="Total column heading"
                      className="font-bold py-0 focus:bg-white/20 hover:border-white/40"
                    />
                  </th>
                </tr>
              </thead>
              <tbody>
                {draft.rows.map((row, idx) => {
                  const displaySl = isDateLikeSerial(row.slOrDate)
                    ? String(idx + 1).padStart(2, "0")
                    : row.slOrDate;
                  return (
                    <tr
                      key={row.id}
                      className="group/row border-b last:border-b-0"
                      style={{
                        borderColor: tintHex(accent, 0.8),
                        backgroundColor: idx % 2 === 1 ? tintHex(accent, 0.95) : "transparent",
                      }}
                    >
                      <td
                        className="py-2.5 px-2 text-center align-middle border-r font-semibold text-slate-700"
                        style={{ borderColor: tintHex(accent, 0.8) }}
                      >
                        <EditableLine
                          value={displaySl}
                          onChange={(v) => updateRow(row.id, { slOrDate: v })}
                          align="center"
                          ariaLabel="Row serial number"
                          className="text-[11px] font-semibold text-slate-700 py-0"
                        />
                      </td>
                      <td
                        className="relative py-2.5 px-3 align-middle border-r"
                        style={{ borderColor: tintHex(accent, 0.8) }}
                      >
                        <EditableLine
                          value={row.title}
                          onChange={(v) => updateRow(row.id, { title: v })}
                          placeholder="Item / Service title..."
                          ariaLabel="Item title"
                          className="text-[12px] font-bold text-slate-900 py-0 placeholder:text-slate-300 print:placeholder:text-transparent"
                        />
                        <EditableArea
                          value={row.description}
                          onChange={(v) => updateRow(row.id, { description: v })}
                          placeholder="Add details / scope description..."
                          ariaLabel="Item description"
                          className="text-[10.5px] text-slate-500 mt-0.5 py-0 placeholder:text-slate-300 print:placeholder:text-transparent"
                          rows={1}
                        />
                        {row.note ? (
                          <EditableArea
                            value={row.note}
                            onChange={(v) => updateRow(row.id, { note: v })}
                            ariaLabel="Item note"
                            className="text-[10px] font-medium text-slate-700 mt-0.5 py-0"
                            rows={1}
                          />
                        ) : null}
                        {draft.rows.length > 1 && (
                          <button
                            type="button"
                            data-print-hide="true"
                            onClick={() => removeRow(row.id)}
                            title="Remove row"
                            className="absolute right-1 top-1 opacity-0 group-hover/row:opacity-100 rounded p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-all cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </td>
                      <td
                        className="py-2.5 px-2 text-center align-middle border-r"
                        style={{ borderColor: tintHex(accent, 0.8) }}
                      >
                        <div
                          className="inline-flex items-center justify-center rounded-md px-2 py-0.5 border max-w-full"
                          style={{
                            backgroundColor: hexToRgba(accent, 0.1),
                            borderColor: hexToRgba(accent, 0.35),
                            color: accent,
                          }}
                        >
                          <EditableLine
                            value={row.serviceType ?? ""}
                            onChange={(v) => updateRow(row.id, { serviceType: v })}
                            align="center"
                            ariaLabel="Service type badge"
                            className="w-[88px] text-[9px] font-extrabold uppercase tracking-wider py-0"
                          />
                        </div>
                      </td>
                      <td
                        className="py-2.5 px-2.5 text-right align-middle border-r font-semibold text-slate-800 tabular-nums"
                        style={{ borderColor: tintHex(accent, 0.8) }}
                      >
                        <AmountCell
                          value={row.amount}
                          currency={currency}
                          onCommit={(val) => updateRow(row.id, { amount: val })}
                          className="text-[11.5px] font-semibold tabular-nums text-slate-800"
                        />
                      </td>
                      <td className="py-2.5 px-3 text-right align-middle font-bold text-slate-900 tabular-nums">
                        {formatSlashAmount(row.amount, currency)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div data-print-hide="true" className="mt-1 flex justify-end">
            <button
              type="button"
              onClick={addRow}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 transition-colors cursor-pointer"
            >
              <Plus className="h-3 w-3" /> Add line item
            </button>
          </div>
        </div>

        {/* Bottom Split: Left (In Words + Payment Mode + QR Verify) | Right (Soft Light Totals Card) */}
        <div className="grid grid-cols-12 gap-4 items-start pt-1">
          {/* Left Side */}
          <div className="col-span-7 space-y-2.5">
            <div
              className="rounded-lg border bg-white px-3 py-2 flex items-start gap-1.5 shadow-sm"
              style={{ borderColor: tintHex(accent, 0.72) }}
            >
              <span className="text-[11px] font-bold text-slate-800 shrink-0 pt-0.5">
                {draft.inWordsLabel}
              </span>
              <EditableArea
                value={draft.inWordsValue}
                onChange={(v) => onChange({ inWordsValue: v })}
                placeholder="Amount in words..."
                ariaLabel="Amount in words"
                className="text-[11px] font-medium text-slate-700 py-0 placeholder:text-slate-300 print:placeholder:text-transparent"
                rows={1}
              />
              <button
                type="button"
                data-print-hide="true"
                onClick={recalcInWords}
                title="Auto-generate amount in words"
                className="shrink-0 mt-0.5 rounded p-0.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <RefreshCw className="h-3 w-3" />
              </button>
            </div>

            <div className="flex items-center gap-1.5 text-[11px]">
              <span className="font-bold text-slate-800 shrink-0">Payment Mode:</span>
              <EditableLine
                value={draft.paymentModeText}
                onChange={(v) => onChange({ paymentModeText: v })}
                ariaLabel="Payment mode"
                className="text-[11px] text-slate-700 py-0"
              />
            </div>

            <div
              className="inline-flex items-center gap-2.5 rounded-xl border bg-white p-2 shadow-sm"
              style={{ borderColor: tintHex(accent, 0.72) }}
            >
              <VerificationQrSvg accent={accent} />
              <div className="space-y-0.5 pr-1">
                <div className="flex items-center gap-1">
                  <EditableLine
                    value={draft.verifyLabel}
                    onChange={(v) => onChange({ verifyLabel: v })}
                    ariaLabel="Verify receipt label"
                    className="w-[144px] text-[9.5px] font-extrabold uppercase tracking-wider text-slate-800 py-0 leading-tight"
                  />
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" style={{ color: accent }} />
                </div>
                <p className="text-[9px] text-slate-500 font-mono">
                  {draft.invoiceNoValue || "INV-DRAFT"}
                </p>
              </div>
            </div>

            <EditableLine
              value={draft.thankYouText}
              onChange={(v) => onChange({ thankYouText: v })}
              ariaLabel="Thank you message"
              className="text-[11.5px] font-bold text-slate-800 py-0 pt-0.5"
            />
          </div>

          {/* Right Side: Soft Light Gradient Totals Card */}
          <div className="col-span-5">
            <div
              className="rounded-xl p-3.5 border shadow-[0_12px_28px_-14px_rgba(15,23,42,0.16)] space-y-1.5 text-[11.5px]"
              style={{
                background: softCardGradient,
                borderColor: softBorder,
              }}
            >
              <div className="flex items-center justify-between gap-2 text-slate-600">
                <span>{draft.subtotalLabel}</span>
                <span className="font-mono tabular-nums font-semibold text-slate-900">
                  {formatReceiptCurrency(rowsTotal, currency)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-slate-600">
                <span className="shrink-0">Discount / Tax:</span>
                <div className="w-[115px]">
                  <AmountCell
                    value={draft.discountTaxValue}
                    currency={currency}
                    formatMode="code"
                    onCommit={(val) => onChange({ discountTaxValue: val })}
                    className="font-mono tabular-nums text-[11.5px] text-slate-800"
                  />
                </div>
              </div>
              <div
                className="flex items-center justify-between gap-2 pt-1.5 border-t font-bold text-[12.5px] text-slate-900"
                style={{ borderColor: tintHex(accent, 0.72) }}
              >
                <span>Total Amount:</span>
                <span className="font-mono tabular-nums">
                  {formatReceiptCurrency(grandTotal, currency)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-slate-600">
                <span className="shrink-0">Paid Amount:</span>
                <div className="w-[115px]">
                  <AmountCell
                    value={draft.paidAmountValue}
                    currency={currency}
                    formatMode="code"
                    onCommit={(val) => onChange({ paidAmountValue: val })}
                    className="font-mono tabular-nums text-[11.5px] font-semibold text-emerald-600"
                  />
                </div>
              </div>

              {draft.showHighlightBar && (
                <div
                  className="mt-2 -mx-3.5 -mb-3.5 px-3.5 py-2.5 rounded-b-[11px] flex items-center justify-between gap-2 font-extrabold text-[11.5px]"
                  style={{
                    background: tableHeaderGradient,
                    color: onBannerText,
                  }}
                >
                  <EditableLine
                    value={
                      draft.highlightBarLabel === "Due Payment"
                        ? "Outstanding Balance:"
                        : `${draft.highlightBarLabel}:`
                    }
                    onChange={(v) => onChange({ highlightBarLabel: v.replace(/:$/, "") })}
                    ariaLabel="Balance label"
                    className="w-[132px] text-[11px] font-bold py-0 focus:bg-white/20 hover:border-white/40"
                  />
                  <span className="font-mono tabular-nums text-right whitespace-nowrap">
                    {formatReceiptCurrency(isPaid ? 0 : balance, currency)}
                    {isPaid ? " (PAID)" : ""}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Spacer pushes Signatures & Footer cleanly to bottom of A4 */}
        <div className="flex-1 min-h-[6mm]" />

        {/* Signature Row with Official CodeNext IT Stamp */}
        <div className="flex items-end justify-between px-4 pb-2.5">
          <div className="w-[170px] text-center">
            <div className="border-t pt-1.5" style={{ borderColor: tintHex(accent, 0.45) }}>
              <EditableLine
                value={draft.customerSignLabel}
                onChange={(v) => onChange({ customerSignLabel: v })}
                align="center"
                ariaLabel="Customer signature label"
                className="text-[11px] font-bold text-slate-800 py-0"
              />
            </div>
          </div>

          <div className="w-[170px] text-center relative">
            <div className="mb-1 flex justify-end pr-2">
              <div
                className="inline-block rounded-md border-[1.5px] px-2.5 py-0.5 -rotate-[8deg] text-[10px] font-black tracking-wide"
                style={{
                  borderColor: accent,
                  color: accent,
                  backgroundColor: tintHex(accent, 0.94),
                }}
              >
                <EditableLine
                  value={draft.stampText}
                  onChange={(v) => onChange({ stampText: v })}
                  align="center"
                  ariaLabel="Company stamp text"
                  className="w-[82px] text-[10px] font-black py-0"
                />
              </div>
            </div>
            <div className="border-t pt-1.5" style={{ borderColor: tintHex(accent, 0.45) }}>
              <EditableLine
                value={draft.authorizedSignLabel}
                onChange={(v) => onChange({ authorizedSignLabel: v })}
                align="center"
                ariaLabel="Authorized signature label"
                className="text-[11px] font-bold text-slate-800 py-0"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Single-Line Soft Gradient Footer Bar (No Fixed Dark/Black) */}
      <div
        className="relative z-10 px-[10mm] py-2.5 text-[8.7px] flex items-center justify-center gap-2 whitespace-nowrap overflow-hidden"
        style={{
          background: footerGradient,
          color: onBannerText,
          borderTop: `2px solid ${tintHex(accent, 0.48)}`,
        }}
      >
        <span className="inline-flex items-center gap-1">
          <Mail className="h-2.5 w-2.5 shrink-0" />
          <span>{draft.email}</span>
        </span>
        <span className="opacity-45">|</span>
        <span className="inline-flex items-center gap-1">
          <Phone className="h-2.5 w-2.5 shrink-0" />
          <span>{draft.phone}</span>
        </span>
        <span className="opacity-45">|</span>
        <span className="inline-flex items-center gap-1">
          <MapPin className="h-2.5 w-2.5 shrink-0" />
          <span>{draft.address}</span>
        </span>
        <span className="opacity-45">|</span>
        <span className="inline-flex items-center gap-1">
          <Globe className="h-2.5 w-2.5 shrink-0" />
          <span>{draft.website}</span>
        </span>
      </div>
    </div>
  );
}
