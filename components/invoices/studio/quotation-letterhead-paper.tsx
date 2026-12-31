"use client";

import { useMemo, type ReactNode } from "react";
import {
  CheckCircle2,
  Globe,
  Mail,
  MapPin,
  Phone,
  Plus,
  Smartphone,
  Trash2,
} from "lucide-react";
import type { InvoiceStudioDraft } from "@/lib/invoice-templates";
import type {
  ProposalFeatureItem,
  ProposalHighlightBullet,
  ProposalPhaseRow,
  ProposalPhaseSection,
  ProposalPricingRow,
  QuotationProposalDraft,
} from "@/lib/quote-templates";
import { CodeNextIconMark, CodeNextInvoiceLogo } from "./codenext-logo";
import { DynamicQrCode } from "./dynamic-qr-code";
import { EditableArea, EditableLine } from "./editable-field";

interface QuotationLetterheadPaperProps {
  draft: InvoiceStudioDraft;
  proposal: QuotationProposalDraft;
  onDraftChange: (patch: Partial<InvoiceStudioDraft>) => void;
  onProposalChange: (patch: Partial<QuotationProposalDraft>) => void;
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
    return [220, 38, 38];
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

function tintHex(hex: string, whiteRatio: number): string {
  const [r, g, b] = parseHexRgb(hex);
  const w = Math.max(0, Math.min(1, whiteRatio));
  const nr = Math.round(r + (255 - r) * w);
  const ng = Math.round(g + (255 - g) * w);
  const nb = Math.round(b + (255 - b) * w);
  return `rgb(${nr}, ${ng}, ${nb})`;
}

function isBrightColor(hex: string): boolean {
  const [r, g, b] = parseHexRgb(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.72;
}

// Conservative body height budgets (px at 96dpi) inside a 296mm (~1119px) A4 sheet
// so content NEVER gets sliced by page breaks or pushes the footer bar out of view.
const PAGE_1_BUDGET_PX = 815;
const PAGE_N_BUDGET_PX = 890;

interface PageBlock {
  key: string;
  height: number;
  node: ReactNode;
}

function packBlocksIntoPages(blocks: PageBlock[]): PageBlock[][] {
  const pages: PageBlock[][] = [];
  let current: PageBlock[] = [];
  let used = 0;

  for (const block of blocks) {
    const budget = pages.length === 0 ? PAGE_1_BUDGET_PX : PAGE_N_BUDGET_PX;
    if (current.length > 0 && used + block.height > budget) {
      pages.push(current);
      current = [block];
      used = block.height;
    } else {
      current.push(block);
      used += block.height;
    }
  }
  if (current.length > 0 || pages.length === 0) {
    pages.push(current);
  }
  return pages;
}

function estimatePricingRowHeight(row: ProposalPricingRow): number {
  const subLines = row.subtitle
    ? Math.max(1, Math.ceil(row.subtitle.length / 68)) +
      (row.subtitle.split("\n").length - 1)
    : 1;
  return 34 + subLines * 15;
}

function estimatePhaseHeight(phase: ProposalPhaseSection): number {
  return 44 + phase.rows.length * 38;
}

export function QuotationLetterheadPaper({
  draft,
  proposal,
  onDraftChange,
  onProposalChange,
}: QuotationLetterheadPaperProps) {
  const accent = draft.accentColor || "#DC2626";
  const bright = isBrightColor(accent);
  const uiAccent = bright ? "#0F172A" : accent;
  const onBannerText = bright ? "#0F172A" : "#FFFFFF";

  const customGrad = draft.customGradient?.trim() || null;
  const headerGradient = customGrad
    ? customGrad
    : bright
      ? "#FFFFFF"
      : `linear-gradient(120deg, ${tintHex(accent, 0.06)} 0%, ${tintHex(accent, 0.2)} 56%, ${tintHex(accent, 0.34)} 100%)`;
  const sectionHeaderGradient = customGrad
    ? customGrad
    : bright
      ? "linear-gradient(90deg, #F1F5F9 0%, #E2E8F0 100%)"
      : `linear-gradient(90deg, ${tintHex(accent, 0.02)} 0%, ${tintHex(accent, 0.18)} 100%)`;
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

  const isPhased = proposal.templateId === "ecommerce_growth_proposal";

  const updateFeature = (id: string, text: string) => {
    onProposalChange({
      features: proposal.features.map((f) => (f.id === id ? { ...f, text } : f)),
    });
  };

  const addFeature = () => {
    const next: ProposalFeatureItem = {
      id: `feat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      text: "New Feature / Module",
    };
    onProposalChange({ features: [...proposal.features, next] });
  };

  const removeFeature = (id: string) => {
    if (proposal.features.length <= 1) return;
    onProposalChange({ features: proposal.features.filter((f) => f.id !== id) });
  };

  const updatePricingRow = (id: string, patch: Partial<ProposalPricingRow>) => {
    onProposalChange({
      pricingRows: proposal.pricingRows.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    });
  };

  const addPricingRow = () => {
    const next: ProposalPricingRow = {
      id: `pr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: "New Service / Offering",
      subtitle: "(Describe deliverables, support, or terms here.)",
      amountText: "0/-",
      billingNote: "(One time / Per Month)",
    };
    onProposalChange({ pricingRows: [...proposal.pricingRows, next] });
  };

  const removePricingRow = (id: string) => {
    if (proposal.pricingRows.length <= 1) return;
    onProposalChange({ pricingRows: proposal.pricingRows.filter((r) => r.id !== id) });
  };

  const updateHighlight = (id: string, patch: Partial<ProposalHighlightBullet>) => {
    onProposalChange({
      highlightBullets: proposal.highlightBullets.map((b) =>
        b.id === id ? { ...b, ...patch } : b
      ),
    });
  };

  const addHighlight = () => {
    onProposalChange({
      highlightBullets: [
        ...proposal.highlightBullets,
        {
          id: `hl-${Date.now()}`,
          label: "New Strategy:",
          text: "Describe key deliverable or growth tactic.",
        },
      ],
    });
  };

  const removeHighlight = (id: string) => {
    if (proposal.highlightBullets.length <= 1) return;
    onProposalChange({
      highlightBullets: proposal.highlightBullets.filter((b) => b.id !== id),
    });
  };

  const updatePhase = (phaseId: string, patch: Partial<ProposalPhaseSection>) => {
    onProposalChange({
      phases: proposal.phases.map((p) => (p.id === phaseId ? { ...p, ...patch } : p)),
    });
  };

  const updatePhaseRow = (
    phaseId: string,
    rowId: string,
    patch: Partial<ProposalPhaseRow>
  ) => {
    onProposalChange({
      phases: proposal.phases.map((p) =>
        p.id === phaseId
          ? {
              ...p,
              rows: p.rows.map((r) => (r.id === rowId ? { ...r, ...patch } : r)),
            }
          : p
      ),
    });
  };

  const addPhaseRow = (phaseId: string) => {
    onProposalChange({
      phases: proposal.phases.map((p) =>
        p.id === phaseId
          ? {
              ...p,
              rows: [
                ...p.rows,
                {
                  id: `ph-r-${Date.now()}`,
                  category: "New Item",
                  description: "Scope description",
                  cost: "0",
                },
              ],
            }
          : p
      ),
    });
  };

  const removePhaseRow = (phaseId: string, rowId: string) => {
    onProposalChange({
      phases: proposal.phases.map((p) =>
        p.id === phaseId && p.rows.length > 1
          ? { ...p, rows: p.rows.filter((r) => r.id !== rowId) }
          : p
      ),
    });
  };

  const statusUpper = (draft.statusValue || "DRAFT").toUpperCase();
  const statusPillBg =
    statusUpper === "ACCEPTED" || statusUpper === "PAID"
      ? "rgba(16, 185, 129, 0.14)"
      : statusUpper === "REJECTED" || statusUpper === "EXPIRED"
        ? "rgba(244, 63, 94, 0.14)"
        : hexToRgba(uiAccent, 0.12);
  const statusPillFg =
    statusUpper === "ACCEPTED" || statusUpper === "PAID"
      ? "#047857"
      : statusUpper === "REJECTED" || statusUpper === "EXPIRED"
        ? "#BE123C"
        : uiAccent;

  // Build ordered atomic blocks & pack them cleanly onto discrete A4 sheets (zero mid-row / mid-signature cuts!)
  const pages = useMemo<PageBlock[][]>(() => {
    const blocks: PageBlock[] = [];

    // 1. Recipient & Date
    blocks.push({
      key: "recipient",
      height: 58,
      node: (
        <div className="relative z-10 flex items-start justify-between gap-4">
          <div className="flex-1 min-w-0 space-y-0.5">
            <EditableLine
              value={proposal.recipientPrefix}
              onChange={(v) => onProposalChange({ recipientPrefix: v })}
              placeholder="The Principal of"
              ariaLabel="Recipient salutation"
              className="text-[11.5px] font-bold text-slate-800 py-0"
            />
            <EditableLine
              value={proposal.recipientName}
              onChange={(v) => {
                onProposalChange({ recipientName: v });
                onDraftChange({ clientName: v });
              }}
              placeholder="Institution / Client Name, Address"
              ariaLabel="Recipient name"
              className="a4-heading-font text-[13px] font-bold text-slate-900 py-0"
            />
          </div>
          <div className="shrink-0 w-[160px] text-right">
            <EditableLine
              value={proposal.dateValue}
              onChange={(v) => onProposalChange({ dateValue: v })}
              align="right"
              placeholder="21 June, 2026"
              ariaLabel="Proposal date"
              className="text-[11.5px] font-bold text-slate-800 py-0"
            />
          </div>
        </div>
      ),
    });

    // 2. Intro Paragraph
    if (proposal.showIntro || proposal.introParagraph.trim().length > 0) {
      const estIntroLines = Math.max(2, Math.ceil(proposal.introParagraph.length / 95));
      blocks.push({
        key: "intro",
        height: 16 + estIntroLines * 17,
        node: (
          <div className="relative z-10">
            <EditableArea
              value={proposal.introParagraph}
              onChange={(v) => onProposalChange({ introParagraph: v })}
              placeholder="Write a brief introduction for this proposal..."
              ariaLabel="Proposal introduction"
              className="text-[11px] leading-[1.45] text-slate-800 py-0"
              rows={2}
            />
          </div>
        ),
      });
    }

    if (isPhased) {
      // Phased Proposal (E-Commerce & Growth): Highlights + Investment Heading + Atomic Phase Cards
      const hlHeight =
        68 +
        proposal.highlightBullets.reduce(
          (sum, b) => sum + 28 + Math.max(1, Math.ceil(b.text.length / 92)) * 15,
          0
        );
      blocks.push({
        key: "highlights",
        height: hlHeight,
        node: (
          <div className="relative z-10 space-y-1.5">
            <div
              className="rounded-lg px-4 py-1.5 text-center shadow-xs"
              style={{ background: sectionHeaderGradient, color: onBannerText }}
            >
              <EditableLine
                value={proposal.highlightsHeading}
                onChange={(v) => onProposalChange({ highlightsHeading: v })}
                align="center"
                ariaLabel="Highlights section heading"
                className="a4-heading-font text-[13px] font-bold py-0 focus:bg-white/20 hover:border-white/40"
              />
            </div>
            <div
              className="rounded-lg border bg-white/55 px-3.5 py-2 space-y-1"
              style={{ borderColor: lightBorder }}
            >
              {proposal.highlightBullets.map((b) => (
                <div key={b.id} className="group/hl flex items-start gap-2 text-[10.5px]">
                  <span
                    className="mt-1.5 h-1.5 w-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: uiAccent }}
                  />
                  <div className="flex-1 min-w-0">
                    <EditableLine
                      value={b.label}
                      onChange={(v) => updateHighlight(b.id, { label: v })}
                      ariaLabel="Highlight title"
                      className="font-bold text-slate-900 py-0"
                    />
                    <EditableArea
                      value={b.text}
                      onChange={(v) => updateHighlight(b.id, { text: v })}
                      ariaLabel="Highlight description"
                      className="text-slate-700 py-0"
                      rows={1}
                    />
                  </div>
                  {proposal.highlightBullets.length > 1 && (
                    <button
                      type="button"
                      data-print-hide="true"
                      onClick={() => removeHighlight(b.id)}
                      className="opacity-0 group-hover/hl:opacity-100 rounded p-0.5 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                      title="Remove bullet"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              ))}
              <div data-print-hide="true" className="flex justify-end">
                <button
                  type="button"
                  onClick={addHighlight}
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                >
                  <Plus className="h-3 w-3" /> Add bullet
                </button>
              </div>
            </div>
          </div>
        ),
      });

      // Pair the Investment heading with the first phase card so heading never orphans!
      proposal.phases.forEach((phase, pIdx) => {
        const phaseCard = (
          <div
            className="rounded-lg border bg-white/55 overflow-hidden"
            style={{ borderColor: lightBorder }}
          >
            <div
              className="flex items-center justify-between px-3 py-1.5 border-b"
              style={{
                backgroundColor: bright ? "#F1F5F9" : hexToRgba(accent, 0.08),
                borderColor: lightBorder,
              }}
            >
              <EditableLine
                value={phase.title}
                onChange={(v) => updatePhase(phase.id, { title: v })}
                ariaLabel="Phase title"
                className="a4-heading-font text-[11.5px] font-bold text-slate-900 py-0"
              />
              <button
                type="button"
                data-print-hide="true"
                onClick={() => addPhaseRow(phase.id)}
                className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[9.5px] font-semibold text-slate-600 hover:bg-white/80 cursor-pointer shrink-0"
              >
                <Plus className="h-2.5 w-2.5" /> Row
              </button>
            </div>
            <div className="divide-y" style={{ borderColor: lightBorder }}>
              {phase.rows.map((r) => (
                <div
                  key={r.id}
                  className="group/pr grid grid-cols-12 items-center gap-2 px-3 py-1.5 text-[10.5px]"
                >
                  <div className="col-span-4 min-w-0">
                    <EditableLine
                      value={r.category}
                      onChange={(v) => updatePhaseRow(phase.id, r.id, { category: v })}
                      ariaLabel="Phase item category"
                      className="font-semibold text-slate-900 py-0"
                    />
                  </div>
                  <div className="col-span-5 min-w-0">
                    <EditableLine
                      value={r.description}
                      onChange={(v) => updatePhaseRow(phase.id, r.id, { description: v })}
                      ariaLabel="Phase item description"
                      className="text-slate-600 py-0"
                    />
                  </div>
                  <div className="col-span-3 flex items-center justify-end gap-1">
                    <EditableLine
                      value={r.cost}
                      onChange={(v) => updatePhaseRow(phase.id, r.id, { cost: v })}
                      align="right"
                      ariaLabel="Phase item cost"
                      className="font-mono font-bold text-slate-900 py-0"
                    />
                    {phase.rows.length > 1 && (
                      <button
                        type="button"
                        data-print-hide="true"
                        onClick={() => removePhaseRow(phase.id, r.id)}
                        className="opacity-0 group-hover/pr:opacity-100 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                        title="Remove row"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        );

        if (pIdx === 0) {
          blocks.push({
            key: `phase-${phase.id}`,
            height: 46 + estimatePhaseHeight(phase),
            node: (
              <div className="relative z-10 space-y-2">
                <div
                  className="rounded-lg px-4 py-1.5 text-center shadow-xs"
                  style={{ background: sectionHeaderGradient, color: onBannerText }}
                >
                  <EditableLine
                    value={proposal.investmentHeading}
                    onChange={(v) => onProposalChange({ investmentHeading: v })}
                    align="center"
                    ariaLabel="Investment heading"
                    className="a4-heading-font text-[13px] font-bold py-0 focus:bg-white/20 hover:border-white/40"
                  />
                </div>
                {phaseCard}
              </div>
            ),
          });
        } else {
          blocks.push({
            key: `phase-${phase.id}`,
            height: 12 + estimatePhaseHeight(phase),
            node: <div className="relative z-10">{phaseCard}</div>,
          });
        }
      });
    } else {
      // School / Service Proposal: Features Block + Chunked Pricings & Offerings Tables
      // If Pricings table grows huge, split rows dynamically onto Page 2/3 WITH the repeated table heading!
      const featureMid = Math.ceil(proposal.features.length / 2);
      const leftFeatures = proposal.features.slice(0, featureMid);
      const rightFeatures = proposal.features.slice(featureMid);
      const featuresHeight = 76 + featureMid * 27;

      blocks.push({
        key: "features",
        height: featuresHeight,
        node: (
          <div className="relative z-10">
            <div
              className="rounded-lg px-4 py-2 text-center shadow-xs"
              style={{ background: sectionHeaderGradient, color: onBannerText }}
            >
              <EditableLine
                value={proposal.featuresHeading}
                onChange={(v) => onProposalChange({ featuresHeading: v })}
                align="center"
                ariaLabel="Features heading"
                className="a4-heading-font text-[14px] font-bold tracking-[0.01em] py-0 focus:bg-white/20 hover:border-white/40"
              />
            </div>

            <div
              className="mt-1.5 rounded-lg border bg-white/55 px-4 py-2.5"
              style={{ borderColor: lightBorder }}
            >
              <div className="grid grid-cols-2 gap-x-6 gap-y-1">
                <div className="space-y-1">
                  {leftFeatures.map((feat, idx) => (
                    <div key={feat.id} className="group/ft flex items-start gap-1.5 text-[11.5px]">
                      <span className="font-bold text-slate-900 shrink-0 tabular-nums pt-[1px]">
                        {idx + 1}.
                      </span>
                      <EditableLine
                        value={feat.text}
                        onChange={(v) => updateFeature(feat.id, v)}
                        placeholder="Feature name"
                        ariaLabel={`Feature ${idx + 1}`}
                        className="font-bold text-slate-900 py-0 leading-snug"
                      />
                      {proposal.features.length > 1 && (
                        <button
                          type="button"
                          data-print-hide="true"
                          onClick={() => removeFeature(feat.id)}
                          title="Remove feature"
                          className="opacity-0 group-hover/ft:opacity-100 mt-0.5 rounded p-0.5 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                <div className="space-y-1">
                  {rightFeatures.map((feat, idx) => {
                    const num = featureMid + idx + 1;
                    return (
                      <div key={feat.id} className="group/ft flex items-start gap-1.5 text-[11.5px]">
                        <span className="font-bold text-slate-900 shrink-0 tabular-nums pt-[1px]">
                          {num}.
                        </span>
                        <EditableLine
                          value={feat.text}
                          onChange={(v) => updateFeature(feat.id, v)}
                          placeholder="Feature name"
                          ariaLabel={`Feature ${num}`}
                          className="font-bold text-slate-900 py-0 leading-snug"
                        />
                        {proposal.features.length > 1 && (
                          <button
                            type="button"
                            data-print-hide="true"
                            onClick={() => removeFeature(feat.id)}
                            title="Remove feature"
                            className="opacity-0 group-hover/ft:opacity-100 mt-0.5 rounded p-0.5 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div data-print-hide="true" className="mt-1.5 flex justify-end">
                <button
                  type="button"
                  onClick={addFeature}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10.5px] font-medium text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 transition-colors cursor-pointer"
                >
                  <Plus className="h-3 w-3" /> Add feature
                </button>
              </div>
            </div>
          </div>
        ),
      });

      // Dynamically split Pricing rows into chunks that respect the remaining page height!
      const usedBeforePricing = blocks.reduce((s, b) => s + b.height, 0) + 24;
      let remBudget = Math.max(120, PAGE_1_BUDGET_PX - usedBeforePricing);
      const chunks: ProposalPricingRow[][] = [];
      let curChunk: ProposalPricingRow[] = [];
      let curHeight = 52; // heading + padding

      for (const row of proposal.pricingRows) {
        const rh = estimatePricingRowHeight(row);
        if (curChunk.length > 0 && curHeight + rh > remBudget) {
          chunks.push(curChunk);
          curChunk = [row];
          curHeight = 52 + rh;
          remBudget = PAGE_N_BUDGET_PX - 24;
        } else {
          curChunk.push(row);
          curHeight += rh;
        }
      }
      if (curChunk.length > 0) chunks.push(curChunk);

      chunks.forEach((chunkRows, cIdx) => {
        const chunkH =
          60 + chunkRows.reduce((s, r) => s + estimatePricingRowHeight(r), 0);
        const isLastChunk = cIdx === chunks.length - 1;
        blocks.push({
          key: `pricing-chunk-${cIdx}`,
          height: chunkH,
          node: (
            <div className="relative z-10">
              <div
                className="rounded-lg px-4 py-2 text-center shadow-xs"
                style={{ background: sectionHeaderGradient, color: onBannerText }}
              >
                {cIdx === 0 ? (
                  <EditableLine
                    value={proposal.pricingsHeading}
                    onChange={(v) => onProposalChange({ pricingsHeading: v })}
                    align="center"
                    ariaLabel="Pricings heading"
                    className="a4-heading-font text-[14px] font-bold tracking-[0.01em] py-0 focus:bg-white/20 hover:border-white/40"
                  />
                ) : (
                  <div className="a4-heading-font text-[14px] font-bold tracking-[0.01em]">
                    {proposal.pricingsHeading} (Continued)
                  </div>
                )}
              </div>

              <div
                className="mt-1.5 rounded-lg border bg-white/55 overflow-hidden"
                style={{ borderColor: lightBorder }}
              >
                <table className="w-full border-collapse">
                  <tbody>
                    {chunkRows.map((row) => (
                      <tr
                        key={row.id}
                        className="group/row border-b last:border-b-0"
                        style={{ borderColor: lightBorder }}
                      >
                        <td
                          className="relative w-[68%] px-4 py-2.5 align-top border-r"
                          style={{ borderColor: lightBorder }}
                        >
                          <EditableLine
                            value={row.title}
                            onChange={(v) => updatePricingRow(row.id, { title: v })}
                            placeholder="Offering / service title"
                            ariaLabel="Offering title"
                            className="a4-heading-font text-[13px] font-bold text-slate-900 py-0"
                          />
                          <EditableArea
                            value={row.subtitle}
                            onChange={(v) => updatePricingRow(row.id, { subtitle: v })}
                            placeholder="Optional terms or details..."
                            ariaLabel="Offering description"
                            className="text-[10.5px] leading-[1.35] text-slate-700 mt-0.5 py-0 placeholder:text-slate-300 print:placeholder:text-transparent"
                            rows={1}
                          />
                          {proposal.pricingRows.length > 1 && (
                            <button
                              type="button"
                              data-print-hide="true"
                              onClick={() => removePricingRow(row.id)}
                              title="Remove row"
                              className="absolute right-1.5 top-1.5 opacity-0 group-hover/row:opacity-100 rounded p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-all cursor-pointer"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          )}
                        </td>
                        <td className="w-[32%] px-4 py-2.5 align-middle text-right">
                          <EditableLine
                            value={row.amountText}
                            onChange={(v) => updatePricingRow(row.id, { amountText: v })}
                            align="right"
                            placeholder="e.g. 6,000 - 8,000/-"
                            ariaLabel="Offering price"
                            className="a4-heading-font text-[14px] font-black text-slate-900 tabular-nums py-0"
                          />
                          <EditableLine
                            value={row.billingNote}
                            onChange={(v) => updatePricingRow(row.id, { billingNote: v })}
                            align="right"
                            placeholder="(Per Month)"
                            ariaLabel="Billing frequency note"
                            className="text-[10px] font-medium text-slate-600 mt-0.5 py-0 placeholder:text-slate-300 print:placeholder:text-transparent"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {isLastChunk && (
                <div data-print-hide="true" className="mt-1 flex justify-end">
                  <button
                    type="button"
                    onClick={addPricingRow}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10.5px] font-medium text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 transition-colors cursor-pointer"
                  >
                    <Plus className="h-3 w-3" /> Add row
                  </button>
                </div>
              )}
            </div>
          ),
        });
      });
    }

    // 4. Closing Note + Regards + Contact Details + Brochure QR Card (kept atomic — NEVER split!)
    blocks.push({
      key: "closing-signature",
      height: 210,
      node: (
        <div className="relative z-10 space-y-3 pt-1">
          <EditableArea
            value={proposal.closingNote}
            onChange={(v) => onProposalChange({ closingNote: v })}
            placeholder="We are glad to send you the best rates for your institution. Pricing can be negotiated by discussion if needed."
            ariaLabel="Closing note"
            className="text-[11px] font-medium leading-[1.4] text-slate-800 py-0"
            rows={1}
          />

          <div className="flex items-end justify-between gap-4 pt-1">
            <div className="space-y-2.5 flex-1 min-w-0">
              <div className="space-y-0.5">
                <EditableLine
                  value={proposal.regardsLabel}
                  onChange={(v) => onProposalChange({ regardsLabel: v })}
                  ariaLabel="Regards label"
                  className="text-[11px] font-semibold text-slate-800 py-0"
                />
                <EditableLine
                  value={proposal.signOffName}
                  onChange={(v) => onProposalChange({ signOffName: v })}
                  ariaLabel="Sign-off name"
                  className="a4-heading-font text-[12px] font-bold text-slate-900 py-0"
                />
                <EditableLine
                  value={proposal.signOffRole}
                  onChange={(v) => onProposalChange({ signOffRole: v })}
                  ariaLabel="Sign-off role"
                  className="text-[11px] font-semibold text-slate-700 py-0"
                />
                <EditableLine
                  value={proposal.signOffCompany}
                  onChange={(v) => onProposalChange({ signOffCompany: v })}
                  ariaLabel="Sign-off company"
                  className="text-[11px] font-bold text-slate-900 py-0"
                />
              </div>

              <div className="space-y-1 text-[10.5px] font-semibold text-slate-800">
                <div className="flex items-center gap-2">
                  <span
                    className="inline-flex h-4 w-4 items-center justify-center rounded shrink-0"
                    style={{
                      backgroundColor: bright ? "#0F172A" : uiAccent,
                      color: "#FFFFFF",
                    }}
                  >
                    <Mail className="h-2.5 w-2.5" />
                  </span>
                  <EditableLine
                    value={proposal.email}
                    onChange={(v) => {
                      onProposalChange({ email: v });
                      onDraftChange({ email: v });
                    }}
                    ariaLabel="Contact email"
                    className="text-[10.5px] font-semibold text-slate-800 py-0"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className="inline-flex h-4 w-4 items-center justify-center rounded shrink-0"
                    style={{
                      backgroundColor: bright ? "#0F172A" : uiAccent,
                      color: "#FFFFFF",
                    }}
                  >
                    <Phone className="h-2.5 w-2.5" />
                  </span>
                  <EditableLine
                    value={proposal.phone}
                    onChange={(v) => {
                      onProposalChange({ phone: v });
                      onDraftChange({ phone: v });
                    }}
                    ariaLabel="Contact phone"
                    className="text-[10.5px] font-semibold text-slate-800 py-0"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className="inline-flex h-4 w-4 items-center justify-center rounded shrink-0"
                    style={{
                      backgroundColor: bright ? "#0F172A" : uiAccent,
                      color: "#FFFFFF",
                    }}
                  >
                    <MapPin className="h-2.5 w-2.5" />
                  </span>
                  <EditableLine
                    value={proposal.address}
                    onChange={(v) => {
                      onProposalChange({ address: v });
                      onDraftChange({ address: v });
                    }}
                    ariaLabel="Office address"
                    className="text-[10.5px] font-semibold text-slate-800 py-0"
                  />
                </div>
              </div>
            </div>

            {draft.showQrCode !== false && (
              <div
                className="shrink-0 inline-flex items-center gap-3 rounded-xl border bg-white/90 px-3 py-2.5 shadow-sm"
                style={{ borderColor: softBorder }}
              >
                <div className="flex flex-col items-center gap-1 w-[74px] text-center">
                  <Smartphone className="h-6 w-6 stroke-[1.75]" style={{ color: uiAccent }} />
                  <EditableArea
                    value={proposal.brochureLabel}
                    onChange={(v) => onProposalChange({ brochureLabel: v })}
                    ariaLabel="Brochure QR label"
                    className="text-[9.5px] font-bold text-slate-800 leading-tight text-center py-0"
                    rows={2}
                  />
                </div>
                <a
                  href={proposal.brochureUrl || "https://www.codenextit.com"}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Scan or click to open digital brochure"
                  className="shrink-0 rounded-md overflow-hidden border border-slate-200/80 bg-white block"
                >
                  <DynamicQrCode
                    value={proposal.brochureUrl || "https://www.codenextit.com"}
                    accentColor={uiAccent}
                    className="h-[74px] w-[74px] block"
                  />
                </a>
              </div>
            )}
          </div>
        </div>
      ),
    });

    return packBlocksIntoPages(blocks);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, proposal, accent, bright, uiAccent, onBannerText, sectionHeaderGradient, softBorder, lightBorder, isPhased]);

  const totalPages = pages.length;

  return (
    <div
      data-multipage="true"
      className="a4-quote-pages-stack flex flex-col gap-6 select-text"
      style={{ width: "210mm" }}
    >
      {pages.map((pageBlocks, pageIdx) => {
        const isFirst = pageIdx === 0;
        return (
          <div
            key={`quote-page-${pageIdx + 1}`}
            data-multipage="true"
            className="a4-quote-page a4-paper-sheet relative flex flex-col justify-between bg-white text-slate-900 shadow-[0_24px_80px_-20px_rgba(15,23,42,0.28)] border border-slate-200 overflow-hidden"
            style={{
              width: "210mm",
              minHeight: "296mm",
              fontFamily: "var(--font-secondary), var(--font-bengali), sans-serif",
            }}
          >
            {/* Ultra-Light Ambient Wash */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                backgroundImage: bright
                  ? "linear-gradient(180deg, #FFFFFF 0%, #F8FAFC 100%)"
                  : `linear-gradient(135deg, ${tintHex(accent, 0.94)} 0%, #FFFFFF 45%, ${tintHex(accent, 0.95)} 100%)`,
              }}
            />

            {/* Header: Full Banner on Page 1, Sleek Continuation Header on Page 2+ */}
            <div className="relative z-10">
              {isFirst ? (
                <>
                  <div
                    className="relative px-[14mm] pt-[7.5mm] pb-[7mm] print:px-[11mm] print:pt-[5mm] print:pb-[5mm] overflow-hidden"
                    style={{
                      background: headerGradient,
                      color: onBannerText,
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
                      <div className="flex items-center">
                        <CodeNextInvoiceLogo headerHex={accent} className="h-[32px] w-auto shrink-0" />
                      </div>
                      <div className="text-right shrink-0">
                        <EditableLine
                          value={draft.docHeading || "QUOTATION"}
                          onChange={(v) => onDraftChange({ docHeading: v })}
                          align="right"
                          ariaLabel="Quotation heading"
                          className={`a4-heading-font w-[320px] font-black tracking-[0.06em] py-0 leading-none text-[30px] ${
                            bright
                              ? "text-slate-900"
                              : "text-white focus:bg-white/20 hover:border-white/40"
                          }`}
                        />
                      </div>
                    </div>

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

                  {/* Sub-bar matching Invoice Letterhead */}
                  <div
                    className="relative px-[14mm] py-[2.5mm] mb-[2mm] print:px-[11mm] print:py-[2mm] flex items-center justify-between gap-4 border-b"
                    style={{ borderColor: lightBorder }}
                  >
                    <div className="flex flex-col gap-0.5 min-w-0">
                      <div className="flex items-center gap-2 text-[12px] font-semibold text-slate-800">
                        <Globe className="h-3.5 w-3.5 shrink-0" style={{ color: uiAccent }} />
                        <EditableLine
                          value={draft.website}
                          onChange={(v) => {
                            onDraftChange({ website: v });
                            onProposalChange({ website: v });
                          }}
                          ariaLabel="Company website"
                          className="w-[220px] text-[12px] font-semibold text-slate-800 py-0"
                        />
                      </div>
                      <span className="pl-[22px] text-[9.5px] font-medium uppercase tracking-[0.08em] text-slate-400">
                        Official Quotation Proposal
                        {totalPages > 1 ? ` • Page ${pageIdx + 1} of ${totalPages}` : ""}
                      </span>
                    </div>

                    <div
                      className="shrink-0 rounded-xl px-3.5 py-1.5 border shadow-xs grid grid-cols-2 gap-x-5 gap-y-1 text-[10.5px]"
                      style={{
                        background: softCardBg,
                        borderColor: softBorder,
                      }}
                    >
                      <div className="flex items-center gap-1.5 min-w-[144px]">
                        <span className="text-slate-500 font-medium shrink-0">
                          {draft.invoiceNoLabel || "Quote No:"}
                        </span>
                        <EditableLine
                          value={draft.invoiceNoValue}
                          onChange={(v) => onDraftChange({ invoiceNoValue: v })}
                          placeholder="QT-2026-0001"
                          align="right"
                          ariaLabel="Quote number"
                          className="font-mono font-bold text-slate-900 py-0 placeholder:text-slate-300 print:placeholder:text-transparent"
                        />
                      </div>

                      <div className="flex items-center justify-between gap-1.5 min-w-[126px]">
                        <span className="text-slate-500 font-medium shrink-0">
                          {draft.statusLabel || "Status:"}
                        </span>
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
                            onChange={(v) => onDraftChange({ statusValue: v })}
                            align="center"
                            ariaLabel="Quote status"
                            className="w-[50px] text-[9.5px] font-bold uppercase py-0"
                          />
                        </span>
                      </div>

                      {draft.showDateLine && (
                        <>
                          <div className="flex items-center gap-1.5">
                            <span className="text-slate-500 font-medium shrink-0">
                              {draft.dateLabel || "Issue Date:"}
                            </span>
                            <EditableLine
                              value={draft.dateValue}
                              onChange={(v) => onDraftChange({ dateValue: v })}
                              placeholder="DD.MM.YYYY"
                              align="right"
                              ariaLabel="Issue date"
                              className="font-mono font-semibold text-slate-800 py-0 placeholder:text-slate-300 print:placeholder:text-transparent"
                            />
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-slate-500 font-medium shrink-0">
                              {draft.dueDateLabel || "Valid Until:"}
                            </span>
                            <EditableLine
                              value={draft.dueDateValue}
                              onChange={(v) => onDraftChange({ dueDateValue: v })}
                              placeholder="DD.MM.YYYY"
                              align="right"
                              ariaLabel="Valid until date"
                              className="font-mono font-semibold text-slate-800 py-0 placeholder:text-slate-300 print:placeholder:text-transparent"
                            />
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                </>
              ) : (
                <div
                  className="px-[14mm] py-3.5 print:px-[11mm] flex items-center justify-between gap-4"
                  style={{
                    background: headerGradient,
                    color: onBannerText,
                    borderBottom: bright ? "2px solid #E2E8F0" : undefined,
                  }}
                >
                  <CodeNextInvoiceLogo headerHex={accent} className="h-[24px] w-auto shrink-0" />
                  <div className="flex items-center gap-3 text-[11px] font-bold uppercase tracking-wider">
                    <span>{draft.docHeading || "QUOTATION"}</span>
                    {draft.invoiceNoValue && (
                      <span className="font-mono opacity-90">{draft.invoiceNoValue}</span>
                    )}
                    <span
                      className="rounded-full px-2.5 py-0.5 text-[10px] font-semibold"
                      style={{
                        backgroundColor: bright
                          ? "rgba(15,23,42,0.08)"
                          : "rgba(255,255,255,0.22)",
                      }}
                    >
                      Page {pageIdx + 1} / {totalPages}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Body Blocks for THIS Discrete A4 Page */}
            <div className="relative z-10 flex flex-col flex-1 px-[14mm] pt-[3mm] pb-[4mm] print:px-[11mm] print:pt-[3mm] print:pb-[2mm] space-y-3">
              {/* Centered Large Watermark on every page */}
              {draft.showWatermark && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-[20mm] bottom-[16mm] flex items-center justify-center overflow-hidden z-0"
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

              {pageBlocks.map((b) => (
                <div key={b.key}>{b.node}</div>
              ))}

              <div className="flex-1 min-h-[2mm]" />
            </div>

            {/* Single-Line Soft Gradient Contact Footer Bar (Email, Phone & Address only — larger text!) */}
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
              {totalPages > 1 && (
                <>
                  <span className="opacity-45">|</span>
                  <span className="font-mono font-bold text-[10px] opacity-90">
                    {pageIdx + 1}/{totalPages}
                  </span>
                </>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
