"use client";

import { useState } from "react";
import {
  Briefcase,
  Building2,
  CheckCircle2,
  Columns3,
  FileText,
  Globe,
  Info,
  Mail,
  MapPin,
  Phone,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  User,
  X,
} from "lucide-react";
import {
  amountToWords,
  formatReceiptCurrency,
  formatSlashAmount,
  type InvoiceStudioDraft,
  type StudioLineRow,
} from "@/lib/invoice-templates";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CodeNextIconMark, CodeNextInvoiceLogo } from "./codenext-logo";
import { DynamicQrCode } from "./dynamic-qr-code";
import { EditableArea, EditableLine } from "./editable-field";

interface LetterheadInvoicePaperProps {
  draft: InvoiceStudioDraft;
  currency: string;
  logoUrl?: string | null;
  verifyUrl?: string;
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

/** Lightness-aware text color so bright/white picks remain crisp. */
function isBrightColor(hex: string): boolean {
  const [r, g, b] = parseHexRgb(hex);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.72;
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

export function LetterheadInvoicePaper({
  draft,
  currency,
  verifyUrl = "https://www.codenextit.com",
  onChange,
}: LetterheadInvoicePaperProps) {
  const accent = draft.accentColor || "#06B6D4";
  const bright = isBrightColor(accent);
  const uiAccent = bright ? "#0F172A" : accent;
  const onBannerText = bright ? "#0F172A" : "#FFFFFF";

  const customGrad = draft.customGradient?.trim() || null;
  const headerGradient = customGrad
    ? customGrad
    : bright
      ? "#FFFFFF"
      : `linear-gradient(120deg, ${tintHex(accent, 0.06)} 0%, ${tintHex(accent, 0.2)} 56%, ${tintHex(accent, 0.34)} 100%)`;
  const tableHeaderGradient = customGrad
    ? customGrad
    : bright
      ? "linear-gradient(90deg, #F1F5F9 0%, #E2E8F0 100%)"
      : `linear-gradient(90deg, ${tintHex(accent, 0.05)} 0%, ${tintHex(accent, 0.2)} 100%)`;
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

  const showSl = draft.showSlColumn !== false;
  const showServiceType = draft.showServiceTypeColumn !== false;
  const showQty = Boolean(draft.showQtyColumn);
  const showTotal = draft.showTotalColumn !== false;
  const customCols = draft.customTableColumns ?? [];
  const [newColName, setNewColName] = useState("");

  const addCustomCol = () => {
    const label = newColName.trim();
    if (!label) return;
    onChange({
      customTableColumns: [
        ...customCols,
        { id: `tcol-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, label },
      ],
    });
    setNewColName("");
  };

  const removeCustomCol = (colId: string) => {
    onChange({
      customTableColumns: customCols.filter((c) => c.id !== colId),
    });
  };

  const rowsTotal = draft.rows.reduce((sum, r) => {
    const q = showQty ? Number(r.quantity) || 1 : 1;
    return sum + q * (Number(r.amount) || 0);
  }, 0);
  const grandTotal = Math.max(0, rowsTotal + (Number(draft.discountTaxValue) || 0));
  const balance = Math.max(0, grandTotal - (Number(draft.paidAmountValue) || 0));
  const isAmountPaid = balance <= 0 && grandTotal > 0;
  const statusUpper = (draft.statusValue || (isAmountPaid ? "PAID" : "UNPAID")).toUpperCase();
  const showPaidSeal = statusUpper === "PAID" || isAmountPaid;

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

  const statusPillBg =
    statusUpper === "PAID"
      ? "rgba(16, 185, 129, 0.14)"
      : statusUpper === "OVERDUE"
        ? "rgba(244, 63, 94, 0.14)"
        : statusUpper === "PARTIAL"
          ? "rgba(245, 158, 11, 0.16)"
          : hexToRgba(uiAccent, 0.12);
  const statusPillFg =
    statusUpper === "PAID"
      ? "#047857"
      : statusUpper === "OVERDUE"
        ? "#BE123C"
        : statusUpper === "PARTIAL"
          ? "#B45309"
          : uiAccent;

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
          backgroundImage: bright
            ? "linear-gradient(180deg, #FFFFFF 0%, #F8FAFC 100%)"
            : `linear-gradient(135deg, ${tintHex(accent, 0.94)} 0%, #FFFFFF 45%, ${tintHex(accent, 0.95)} 100%)`,
        }}
      />

      {/* TOP SECTION: Smart-Contrast Header Banner */}
      <div className="relative z-10">
        <div
          className="relative px-[14mm] pt-[8mm] pb-[7.5mm] print:px-[11mm] print:pt-[5mm] print:pb-[5mm] overflow-hidden"
          style={{
            background: headerGradient,
            color: onBannerText,
          }}
        >
          {/* Subtle Geometric Accents */}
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
            {/* Official CodeNext IT SVG Logo (Smart Color Adaptation) */}
            <div className="flex items-center">
              <CodeNextInvoiceLogo headerHex={accent} className="h-[32px] w-auto shrink-0" />
            </div>

            {/* Right Heading */}
            <div className="text-right shrink-0">
              <EditableLine
                value={draft.docHeading}
                onChange={(v) => onChange({ docHeading: v })}
                align="right"
                ariaLabel="Document heading"
                className={`a4-heading-font w-[320px] font-black tracking-[0.06em] py-0 leading-none ${
                  draft.docHeading.trim().length > 8 ? "text-[30px]" : "text-[34px]"
                } ${
                  bright
                    ? "text-slate-900"
                    : "text-white focus:bg-white/20 hover:border-white/40"
                }`}
              />
            </div>
          </div>

          {/* Bottom Stripe */}
          <div
            aria-hidden="true"
            className="absolute bottom-0 left-0 right-0 h-[3.5px]"
            style={{
              background: bright
                ? "linear-gradient(90deg, #0C1E30 0%, #CBD5E1 48%, #FF001F 100%)"
                : `linear-gradient(90deg, ${tintHex(accent, 0.45)} 0%, ${accent} 50%, ${tintHex(accent, 0.45)} 100%)`,
            }}
          />
        </div>

        {/* Balanced Single-Band Row: Website (Left) + Compact 2x2 Metadata Card (Right) — zero dead space */}
        <div
          className="relative px-[14mm] py-[2.8mm] mb-[2.5mm] print:px-[11mm] print:py-[2mm] print:mb-[1.5mm] flex items-center justify-between gap-4 border-b"
          style={{ borderColor: lightBorder }}
        >
          <div className="flex flex-col gap-0.5 min-w-0">
            <div className="flex items-center gap-2 text-[12px] font-semibold text-slate-800">
              <Globe className="h-3.5 w-3.5 shrink-0" style={{ color: uiAccent }} />
              <EditableLine
                value={draft.website}
                onChange={(v) => onChange({ website: v })}
                ariaLabel="Company website"
                className="w-[220px] text-[12px] font-semibold text-slate-800 py-0"
              />
            </div>
            <span className="pl-[22px] text-[9.5px] font-medium uppercase tracking-[0.08em] text-slate-400">
              Official Billing Statement
            </span>
          </div>

          {/* Compact 2x2 Metadata Grid matching left height cleanly */}
          <div
            className="shrink-0 rounded-xl px-3.5 py-2 border shadow-xs grid grid-cols-2 gap-x-5 gap-y-1 text-[10.5px]"
            style={{
              background: softCardBg,
              borderColor: softBorder,
            }}
          >
            <div className="flex items-center gap-1.5 min-w-[148px]">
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

            <div className="flex items-center justify-between gap-1.5 min-w-[132px]">
              <span className="text-slate-500 font-medium shrink-0">{draft.statusLabel}</span>
              <span
                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider"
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
                  className="w-[46px] text-[9.5px] font-bold uppercase py-0"
                />
              </span>
            </div>

            {draft.showDateLine && (
              <>
                <div className="flex items-center gap-1.5">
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
                <div className="flex items-center gap-1.5">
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
          </div>
        </div>
      </div>

      {/* MAIN BODY (With full-area CN logo watermark clearly visible through translucent table!) */}
      <div className="relative z-10 flex flex-col flex-1 px-[14mm] pb-[4mm] print:px-[11mm] print:pb-[2mm] space-y-3 print:space-y-2">
        {/* Centered Large Watermark Behind Translucent Cards & Table */}
        {draft.showWatermark && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-[24mm] bottom-[18mm] flex items-center justify-center overflow-hidden z-0"
          >
            {draft.watermarkMode === "image" && draft.watermarkImageUrl ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={draft.watermarkImageUrl}
                alt=""
                className="select-none object-contain max-w-[85%] max-h-[85%]"
                style={{
                  opacity: draft.watermarkOpacity,
                  width: `${Math.round(310 * (draft.watermarkSize / 100))}px`,
                }}
              />
            ) : draft.watermarkMode === "text" && draft.watermarkText.trim() ? (
              <div
                className="text-center font-black uppercase tracking-[0.06em] select-none leading-[0.95] -rotate-[12deg] max-w-[90%]"
                style={{
                  fontSize: `${Math.round(52 * (draft.watermarkSize / 100))}px`,
                  opacity: draft.watermarkOpacity,
                  color: uiAccent,
                }}
              >
                {draft.watermarkText}
              </div>
            ) : (
              <CodeNextIconMark
                accentColor={accent}
                className="select-none"
                style={{
                  opacity: draft.watermarkOpacity,
                  width: `${Math.round(320 * (draft.watermarkSize / 100))}px`,
                  height: `${Math.round(320 * (draft.watermarkSize / 100))}px`,
                }}
              />
            )}
          </div>
        )}

        {/* Subject / Project Highlight Banner */}
        <div
          className="relative z-10 rounded-xl border px-3.5 py-2 shadow-sm"
          style={{
            background: bright
              ? "rgba(248, 250, 252, 0.55)"
              : `linear-gradient(90deg, ${hexToRgba(accent, 0.08)} 0%, rgba(255,255,255,0.45) 100%)`,
            borderColor: lightBorder,
            borderLeftWidth: "4px",
            borderLeftColor: uiAccent,
          }}
        >
          <div className="flex items-center gap-2">
            <FileText className="h-3.5 w-3.5 shrink-0" style={{ color: uiAccent }} />
            <EditableLine
              value={draft.subjectBannerTitle}
              onChange={(v) => onChange({ subjectBannerTitle: v })}
              ariaLabel="Invoice subject title"
              className="a4-heading-font text-[12px] font-extrabold uppercase tracking-[0.04em] text-slate-900 py-0"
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
        <div className="relative z-10 grid grid-cols-2 gap-3.5">
          {/* BILL TO / CUSTOMER */}
          <div
            className="rounded-xl border bg-white/55 shadow-sm overflow-hidden"
            style={{ borderColor: lightBorder }}
          >
            <div
              className="flex items-center gap-1.5 border-b px-3 py-1.5"
              style={{
                background: bright ? "rgba(241, 245, 249, 0.72)" : hexToRgba(accent, 0.08),
                borderColor: lightBorder,
              }}
            >
              <User className="h-3 w-3 shrink-0" style={{ color: uiAccent }} />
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
                className="a4-heading-font text-[13px] font-bold text-slate-900 py-0 placeholder:text-slate-300 print:placeholder:text-transparent"
              />
              <div className="flex items-start gap-1.5 text-slate-600">
                <Building2 className="h-3 w-3 mt-0.5 shrink-0" style={{ color: uiAccent }} />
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
                <Phone className="h-3 w-3 shrink-0" style={{ color: uiAccent }} />
                <EditableLine
                  value={draft.clientMetaLine}
                  onChange={(v) => onChange({ clientMetaLine: v })}
                  placeholder="Client ID / Phone number"
                  ariaLabel="Client contact meta"
                  className="text-[10.5px] text-slate-600 py-0 placeholder:text-slate-300 print:placeholder:text-transparent"
                />
              </div>
              <div className="flex items-center gap-1.5 text-slate-600">
                <Info className="h-3 w-3 shrink-0" style={{ color: uiAccent }} />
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
            className="rounded-xl border bg-white/55 shadow-sm overflow-hidden"
            style={{ borderColor: lightBorder }}
          >
            <div
              className="flex items-center gap-1.5 border-b px-3 py-1.5"
              style={{
                background: bright ? "rgba(241, 245, 249, 0.72)" : hexToRgba(accent, 0.08),
                borderColor: lightBorder,
              }}
            >
              <Briefcase className="h-3 w-3 shrink-0" style={{ color: uiAccent }} />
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
                className="a4-heading-font text-[13px] font-bold text-slate-900 py-0"
              />
              <div className="flex items-start gap-1.5 text-slate-600">
                <MapPin className="h-3 w-3 mt-0.5 shrink-0" style={{ color: uiAccent }} />
                <EditableArea
                  value={draft.address}
                  onChange={(v) => onChange({ address: v })}
                  ariaLabel="Provider address"
                  className="text-[10.5px] text-slate-600 py-0"
                  rows={1}
                />
              </div>
              <div className="flex items-center gap-1.5 text-slate-600">
                <Mail className="h-3 w-3 shrink-0" style={{ color: uiAccent }} />
                <EditableLine
                  value={draft.email}
                  onChange={(v) => onChange({ email: v })}
                  ariaLabel="Provider email"
                  className="text-[10.5px] text-slate-600 py-0"
                />
              </div>
              <div className="flex items-center gap-1.5 text-slate-600">
                <Phone className="h-3 w-3 shrink-0" style={{ color: uiAccent }} />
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

        {/* Modern Rounded Translucent Table (watermark shines cleanly through!) */}
        <div className="relative z-10">
          <div
            className="rounded-xl border bg-transparent shadow-sm overflow-hidden"
            style={{ borderColor: softBorder }}
          >
            <table className="w-full border-collapse text-[11.5px] bg-transparent">
              <thead>
                <tr
                  style={{
                    background: tableHeaderGradient,
                    color: onBannerText,
                  }}
                >
                  {showSl && (
                    <th className="w-[7%] py-2.5 px-2.5 text-center text-[10.5px] font-bold uppercase tracking-wider border-r border-slate-400/20">
                      <EditableLine
                        value={draft.slColumnLabel}
                        onChange={(v) => onChange({ slColumnLabel: v })}
                        align="center"
                        ariaLabel="SL column heading"
                        className="font-bold py-0 focus:bg-white/20 hover:border-white/40"
                      />
                    </th>
                  )}
                  <th className="py-2.5 px-3 text-left text-[10.5px] font-bold uppercase tracking-wider border-r border-slate-400/20">
                    <EditableLine
                      value={draft.descColumnLabel}
                      onChange={(v) => onChange({ descColumnLabel: v })}
                      ariaLabel="Description column heading"
                      className="font-bold py-0 focus:bg-white/20 hover:border-white/40"
                    />
                  </th>
                  {showServiceType && (
                    <th className="w-[16%] py-2.5 px-2 text-center text-[10.5px] font-bold uppercase tracking-wider border-r border-slate-400/20">
                      <EditableLine
                        value={draft.serviceTypeColumnLabel}
                        onChange={(v) => onChange({ serviceTypeColumnLabel: v })}
                        align="center"
                        ariaLabel="Service type column heading"
                        className="font-bold py-0 focus:bg-white/20 hover:border-white/40"
                      />
                    </th>
                  )}
                  {customCols.map((col) => (
                    <th
                      key={col.id}
                      className="w-[13%] py-2.5 px-2 text-center text-[10.5px] font-bold uppercase tracking-wider border-r border-slate-400/20"
                    >
                      <EditableLine
                        value={col.label}
                        onChange={(v) =>
                          onChange({
                            customTableColumns: customCols.map((c) =>
                              c.id === col.id ? { ...c, label: v } : c
                            ),
                          })
                        }
                        align="center"
                        ariaLabel={`${col.label} column heading`}
                        className="font-bold py-0 focus:bg-white/20 hover:border-white/40"
                      />
                    </th>
                  ))}
                  {showQty && (
                    <th className="w-[9%] py-2.5 px-2 text-center text-[10.5px] font-bold uppercase tracking-wider border-r border-slate-400/20">
                      <EditableLine
                        value={draft.qtyColumnLabel || "QTY"}
                        onChange={(v) => onChange({ qtyColumnLabel: v })}
                        align="center"
                        ariaLabel="Quantity column heading"
                        className="font-bold py-0 focus:bg-white/20 hover:border-white/40"
                      />
                    </th>
                  )}
                  <th
                    className={`w-[15%] py-2.5 px-2.5 text-right text-[10.5px] font-bold uppercase tracking-wider ${
                      showTotal ? "border-r border-slate-400/20" : ""
                    }`}
                  >
                    <EditableLine
                      value={draft.priceColumnLabel}
                      onChange={(v) => onChange({ priceColumnLabel: v })}
                      align="right"
                      ariaLabel="Price column heading"
                      className="font-bold py-0 focus:bg-white/20 hover:border-white/40"
                    />
                  </th>
                  {showTotal && (
                    <th className="w-[15%] py-2.5 px-3 text-right text-[10.5px] font-bold uppercase tracking-wider">
                      <EditableLine
                        value={draft.totalColumnLabel}
                        onChange={(v) => onChange({ totalColumnLabel: v })}
                        align="right"
                        ariaLabel="Total column heading"
                        className="font-bold py-0 focus:bg-white/20 hover:border-white/40"
                      />
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="bg-transparent">
                {draft.rows.map((row, idx) => {
                  const displaySl = isDateLikeSerial(row.slOrDate)
                    ? String(idx + 1).padStart(2, "0")
                    : row.slOrDate;
                  const rowQty = showQty ? Number(row.quantity) || 1 : 1;
                  const rowLineTotal = rowQty * (Number(row.amount) || 0);
                  return (
                    <tr
                      key={row.id}
                      className="group/row border-b last:border-b-0"
                      style={{
                        borderColor: lightBorder,
                        backgroundColor:
                          idx % 2 === 1
                            ? bright
                              ? "rgba(241, 245, 249, 0.35)"
                              : hexToRgba(accent, 0.035)
                            : "transparent",
                      }}
                    >
                      {showSl && (
                        <td
                          className="py-2.5 px-2 print:py-1.5 text-center align-middle border-r font-semibold text-slate-700"
                          style={{ borderColor: lightBorder }}
                        >
                          <EditableLine
                            value={displaySl}
                            onChange={(v) => updateRow(row.id, { slOrDate: v })}
                            align="center"
                            ariaLabel="Row serial number"
                            className="text-[11px] font-semibold text-slate-700 py-0"
                          />
                        </td>
                      )}
                      <td
                        className="relative py-2.5 px-3 print:py-1.5 align-middle border-r"
                        style={{ borderColor: lightBorder }}
                      >
                        <EditableLine
                          value={row.title}
                          onChange={(v) => updateRow(row.id, { title: v })}
                          placeholder="Item / Service title..."
                          ariaLabel="Item title"
                          className="a4-heading-font text-[12px] font-bold text-slate-900 py-0 placeholder:text-slate-300 print:placeholder:text-transparent"
                        />
                        <EditableArea
                          value={row.description}
                          onChange={(v) => updateRow(row.id, { description: v })}
                          placeholder="Add details / scope description..."
                          ariaLabel="Item description"
                          className="text-[10.5px] text-slate-600 mt-0.5 py-0 placeholder:text-slate-300 print:placeholder:text-transparent"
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
                      {showServiceType && (
                        <td
                          className="py-2.5 px-2 print:py-1.5 text-center align-middle border-r"
                          style={{ borderColor: lightBorder }}
                        >
                          <div
                            className="inline-flex items-center justify-center rounded-md px-2 py-0.5 border max-w-full"
                            style={{
                              backgroundColor: bright
                                ? "rgba(241, 245, 249, 0.85)"
                                : hexToRgba(accent, 0.1),
                              borderColor: bright ? "#CBD5E1" : hexToRgba(accent, 0.35),
                              color: uiAccent,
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
                      )}
                      {customCols.map((col) => (
                        <td
                          key={col.id}
                          className="py-2.5 px-2 print:py-1.5 text-center align-middle border-r text-slate-700"
                          style={{ borderColor: lightBorder }}
                        >
                          <EditableLine
                            value={row.customCells?.[col.id] ?? ""}
                            onChange={(v) =>
                              updateRow(row.id, {
                                customCells: { ...(row.customCells ?? {}), [col.id]: v },
                              })
                            }
                            placeholder="—"
                            align="center"
                            ariaLabel={`${col.label} value`}
                            className="text-[11px] font-medium text-slate-700 py-0 placeholder:text-slate-300 print:placeholder:text-transparent"
                          />
                        </td>
                      ))}
                      {showQty && (
                        <td
                          className="py-2.5 px-2 print:py-1.5 text-center align-middle border-r font-semibold text-slate-800 tabular-nums"
                          style={{ borderColor: lightBorder }}
                        >
                          <EditableLine
                            value={String(row.quantity ?? 1)}
                            onChange={(v) => {
                              const n = Number(v);
                              updateRow(row.id, {
                                quantity: Number.isFinite(n) && n > 0 ? n : 1,
                              });
                            }}
                            align="center"
                            ariaLabel="Quantity"
                            className="text-[11.5px] font-semibold tabular-nums text-slate-800 py-0"
                          />
                        </td>
                      )}
                      <td
                        className={`py-2.5 px-2.5 print:py-1.5 text-right align-middle font-semibold text-slate-800 tabular-nums ${
                          showTotal ? "border-r" : ""
                        }`}
                        style={{ borderColor: lightBorder }}
                      >
                        <AmountCell
                          value={row.amount}
                          currency={currency}
                          onCommit={(val) => updateRow(row.id, { amount: val })}
                          className="text-[11.5px] font-semibold tabular-nums text-slate-800"
                        />
                      </td>
                      {showTotal && (
                        <td className="py-2.5 px-3 print:py-1.5 text-right align-middle font-bold text-slate-900 tabular-nums">
                          {formatSlashAmount(rowLineTotal, currency)}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div data-print-hide="true" className="mt-1 flex items-center justify-end gap-2">
            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 transition-colors cursor-pointer"
                >
                  <Columns3 className="h-3 w-3" /> Columns
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-60 rounded-2xl p-3 space-y-2.5">
                <p className="text-xs font-semibold">Customize Table Columns</p>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => onChange({ showSlColumn: !showSl })}
                    className={`rounded-lg border px-2 py-1 text-[10.5px] font-semibold cursor-pointer ${
                      showSl
                        ? "border-primary/40 bg-primary/10 text-primary"
                        : "border-border text-muted-foreground"
                    }`}
                  >
                    SL
                  </button>
                  <button
                    type="button"
                    onClick={() => onChange({ showServiceTypeColumn: !showServiceType })}
                    className={`rounded-lg border px-2 py-1 text-[10.5px] font-semibold cursor-pointer ${
                      showServiceType
                        ? "border-primary/40 bg-primary/10 text-primary"
                        : "border-border text-muted-foreground"
                    }`}
                  >
                    Service Type
                  </button>
                  <button
                    type="button"
                    onClick={() => onChange({ showQtyColumn: !showQty })}
                    className={`rounded-lg border px-2 py-1 text-[10.5px] font-semibold cursor-pointer ${
                      showQty
                        ? "border-primary/40 bg-primary/10 text-primary"
                        : "border-border text-muted-foreground"
                    }`}
                  >
                    QTY
                  </button>
                  <button
                    type="button"
                    onClick={() => onChange({ showTotalColumn: !showTotal })}
                    className={`rounded-lg border px-2 py-1 text-[10.5px] font-semibold cursor-pointer ${
                      showTotal
                        ? "border-primary/40 bg-primary/10 text-primary"
                        : "border-border text-muted-foreground"
                    }`}
                  >
                    Total
                  </button>
                </div>

                {customCols.length > 0 && (
                  <div className="space-y-1 pt-1 border-t border-border/50">
                    {customCols.map((col) => (
                      <div
                        key={col.id}
                        className="flex items-center justify-between gap-2 text-xs rounded-md bg-muted/40 px-2 py-1"
                      >
                        <span className="truncate font-medium">{col.label}</span>
                        <button
                          type="button"
                          onClick={() => removeCustomCol(col.id)}
                          className="text-muted-foreground hover:text-destructive cursor-pointer"
                          title={`Remove ${col.label}`}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex items-center gap-1.5 pt-1 border-t border-border/50">
                  <input
                    type="text"
                    value={newColName}
                    onChange={(e) => setNewColName(e.target.value)}
                    placeholder="e.g. Duration"
                    className="h-7 flex-1 min-w-0 rounded-lg border border-border bg-background px-2 text-[11px]"
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addCustomCol();
                      }
                    }}
                  />
                  <button
                    type="button"
                    onClick={addCustomCol}
                    className="h-7 rounded-lg bg-primary px-2 text-[11px] font-semibold text-primary-foreground cursor-pointer shrink-0"
                  >
                    + Add
                  </button>
                </div>
              </PopoverContent>
            </Popover>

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
        <div className="relative z-10 grid grid-cols-12 gap-4 items-start pt-1">
          {/* Left Side */}
          <div className="col-span-7 space-y-2.5">
            <div
              className="rounded-lg border bg-white/75 px-3 py-2 flex items-start gap-1.5 shadow-sm"
              style={{ borderColor: lightBorder }}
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

            {draft.showQrCode !== false && (
              <div
                className="inline-flex items-center gap-2.5 rounded-xl border bg-white/85 p-2 shadow-sm"
                style={{ borderColor: lightBorder }}
              >
                <a
                  href={verifyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Scan or click to verify invoice"
                  className="shrink-0 rounded-md overflow-hidden border border-slate-200/80 bg-white block"
                >
                  <DynamicQrCode
                    value={verifyUrl}
                    accentColor={uiAccent}
                    className="h-[52px] w-[52px] block"
                  />
                </a>
                <div className="space-y-0.5 pr-1">
                  <div className="flex items-center gap-1">
                    <EditableLine
                      value={draft.verifyLabel}
                      onChange={(v) => onChange({ verifyLabel: v })}
                      ariaLabel="Verify receipt label"
                      className="w-[144px] text-[9.5px] font-extrabold uppercase tracking-wider text-slate-800 py-0 leading-tight"
                    />
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" style={{ color: uiAccent }} />
                  </div>
                  <p className="text-[9px] text-slate-500 font-mono">
                    {draft.invoiceNoValue || "INV-DRAFT"}
                  </p>
                </div>
              </div>
            )}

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
              className="rounded-xl p-3.5 border shadow-[0_12px_28px_-14px_rgba(15,23,42,0.14)] space-y-1.5 text-[11.5px]"
              style={{
                background: softCardBg,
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
                style={{ borderColor: lightBorder }}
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
                    {formatReceiptCurrency(
                      draft.highlightBarLabel === "Paid Amount"
                        ? draft.paidAmountValue
                        : isAmountPaid
                          ? 0
                          : balance,
                      currency
                    )}
                    {isAmountPaid ? " (PAID)" : ""}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Spacer pushes PAID Seal & Software-Generated Note cleanly near bottom */}
        <div className="flex-1 min-h-[6mm]" />

        {/* PAID + Payment Date Seal (only when invoice is PAID) */}
        {showPaidSeal && (
          <div className="relative z-10 flex justify-center pb-3">
            <div
              className="-rotate-[7deg] rounded-2xl border-[2.5px] border-emerald-600/85 px-6 py-2.5 text-center shadow-sm select-none"
              style={{
                backgroundColor: "rgba(16, 185, 129, 0.06)",
                boxShadow:
                  "0 0 0 3px rgba(255,255,255,0.85), 0 0 0 4.5px rgba(5,150,105,0.45)",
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
                value={draft.paidDateValue || draft.dateValue}
                onChange={(v) => onChange({ paidDateValue: v })}
                placeholder="DD.MM.YYYY"
                align="center"
                ariaLabel="Paid date"
                className="w-[104px] text-[11px] font-mono font-bold text-emerald-800 py-0 leading-tight"
              />
            </div>
          </div>
        )}

        {/* Software-Generated Footer Note (replaces Customer/Authorized Signatures) */}
        <div
          className="relative z-10 border-t pt-2.5 pb-1 text-center"
          style={{ borderColor: lightBorder }}
        >
          <div className="inline-flex items-center justify-center text-[10.5px] font-bold text-slate-900">
            <EditableLine
              value={
                (
                  draft.footerNote ||
                  "This invoice generated from software, doesn't need any sign or authorization."
                ).replace(/^-\s*/, "")
              }
              onChange={(v) => onChange({ footerNote: v.replace(/^-\s*/, "") })}
              align="center"
              ariaLabel="Invoice footer disclaimer"
              className="w-[500px] text-[10.5px] font-bold text-slate-900 py-0"
            />
          </div>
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
