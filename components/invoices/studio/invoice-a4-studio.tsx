"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  Droplets,
  FileCheck2,
  FileSpreadsheet,
  Globe,
  ImagePlus,
  Layers,
  Link2,
  Loader2,
  Mail,
  MessageCircle,
  Palette,
  Printer,
  RotateCcw,
  Share2,
  Trash2,
  Type,
  Wrench,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { toast } from "sonner";
import {
  getInvoiceDetail,
  type DueStudioInvoiceOption,
  type SerializedInvoiceDetail,
} from "@/app/actions/invoices";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatCurrency } from "@/lib/format";
import {
  INVOICE_TEMPLATES,
  STUDIO_COLOR_PRESETS,
  TEMPLATE_MAP,
  applyTemplateMeta,
  buildBlankStudioDraft,
  buildInitialStudioDraft,
  isValidTemplateId,
  type InvoiceStudioDraft,
  type InvoiceTemplateId,
  type WorkspaceBrandingInfo,
} from "@/lib/invoice-templates";
import { downloadV2InvoicePdf, downloadV2ReceiptPdf } from "@/lib/pdf/v2-helpers";
import { cn } from "@/lib/utils";
import { LetterheadInvoicePaper } from "./letterhead-invoice-paper";
import { ReceiptPaper } from "./receipt-paper";

const TEMPLATE_ICONS: Record<InvoiceTemplateId, typeof Globe> = {
  domain_hosting_sms: Globe,
  milestone_phase: Layers,
  advance_due: FileSpreadsheet,
  monthly_maintenance: Wrench,
  official_receipt: FileCheck2,
};

const MIN_ZOOM = 0.4;
const MAX_ZOOM = 1.8;
const ZOOM_STEP = 0.1;

function clampZoom(value: number): number {
  return Math.round(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value)) * 100) / 100;
}

const emptySubscribe = () => () => {};
const getNativeShareSnapshot = () =>
  typeof navigator !== "undefined" && typeof navigator.share === "function";
const getServerNativeShareSnapshot = () => false;

interface InvoiceA4StudioProps {
  detail: SerializedInvoiceDetail | null;
  branding: WorkspaceBrandingInfo;
  dueInvoices: DueStudioInvoiceOption[];
  initialTemplate?: string | null;
}

export function InvoiceA4Studio({
  detail: initialDetail,
  branding,
  dueInvoices,
  initialTemplate = null,
}: InvoiceA4StudioProps) {
  const validInitialTemplate = isValidTemplateId(initialTemplate) ? initialTemplate : null;
  const [selectedDetail, setSelectedDetail] = useState<SerializedInvoiceDetail | null>(
    initialDetail
  );
  const [loadingInvoice, setLoadingInvoice] = useState(false);

  const storageKey = selectedDetail
    ? `cnit-invoice-studio-${selectedDetail.id}`
    : "cnit-invoice-studio-blank";

  const [draft, setDraft] = useState<InvoiceStudioDraft>(() =>
    initialDetail
      ? buildInitialStudioDraft(initialDetail, branding, validInitialTemplate)
      : buildBlankStudioDraft(branding, validInitialTemplate)
  );
  const [zoom, setZoom] = useState<number>(0.85);
  const [copiedLink, setCopiedLink] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const canNativeShare = useSyncExternalStore(
    emptySubscribe,
    getNativeShareSnapshot,
    getServerNativeShareSnapshot
  );
  const hydratedKeyRef = useRef<string | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  // Activate scoped A4 print rules only while Studio is mounted
  useEffect(() => {
    document.body.dataset.a4Print = "true";
    return () => {
      delete document.body.dataset.a4Print;
    };
  }, []);

  // Ctrl/Cmd + mouse wheel zoom on the A4 desk canvas
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.06 : -0.06;
      setZoom((prev) => clampZoom(prev + delta));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  // Hydrate saved edits from localStorage after mount (only for invoice-specific pages)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const timer = window.setTimeout(() => {
      if (initialDetail && !validInitialTemplate) {
        try {
          const saved = window.localStorage.getItem(`cnit-invoice-studio-${initialDetail.id}`);
          if (saved) {
            const parsed = JSON.parse(saved) as Partial<InvoiceStudioDraft>;
            if (parsed && typeof parsed === "object" && isValidTemplateId(parsed.templateId)) {
              const sanitizedRows = Array.isArray(parsed.rows)
                ? parsed.rows.map((r, idx) => ({
                    ...r,
                    slOrDate:
                      !r.slOrDate || /\d{2}[./-]\d{2}[./-]\d{2,4}|\b(19|20)\d{2}\b/.test(r.slOrDate)
                        ? String(idx + 1).padStart(2, "0")
                        : r.slOrDate,
                    serviceType: r.serviceType ?? "IT SERVICE",
                  }))
                : undefined;
              setDraft((prev) => ({
                ...prev,
                ...parsed,
                ...(sanitizedRows ? { rows: sanitizedRows } : {}),
              }));
            }
          }
        } catch {
          // Ignore corrupt draft cache
        }
      }
      hydratedKeyRef.current = initialDetail
        ? `cnit-invoice-studio-${initialDetail.id}`
        : "cnit-invoice-studio-blank";
    }, 0);
    return () => window.clearTimeout(timer);
  }, [initialDetail, validInitialTemplate]);

  // Persist edits softly to localStorage once hydrated (zero DB mutation)
  useEffect(() => {
    if (typeof window === "undefined" || hydratedKeyRef.current !== storageKey) return;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(draft));
    } catch {
      // Ignore quota errors (e.g., large watermark images)
    }
  }, [storageKey, draft]);

  const activeMeta = TEMPLATE_MAP[draft.templateId];
  const currency = selectedDetail?.currency ?? "BDT";

  const patchDraft = (patch: Partial<InvoiceStudioDraft>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
  };

  const handleSelectClientInvoice = async (invoiceId: string) => {
    if (invoiceId === "__blank") {
      setSelectedDetail(null);
      const freshBlank = buildBlankStudioDraft(branding, draft.templateId);
      setDraft({
        ...freshBlank,
        accentColor: draft.accentColor,
        watermarkMode: draft.watermarkMode,
        watermarkImageUrl: draft.watermarkImageUrl,
        watermarkOpacity: draft.watermarkOpacity,
        watermarkSize: draft.watermarkSize,
        showWatermark: draft.showWatermark,
      });
      hydratedKeyRef.current = "cnit-invoice-studio-blank";
      toast.success("Cleared A4 sheet to blank mode.");
      return;
    }

    setLoadingInvoice(true);
    try {
      const res = await getInvoiceDetail(invoiceId);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setSelectedDetail(res.data);
      const loadedDraft = buildInitialStudioDraft(res.data, branding, null);
      setDraft(loadedDraft);
      hydratedKeyRef.current = `cnit-invoice-studio-${res.data.id}`;
      toast.success(`Loaded ${res.data.invoiceNumber} — ${res.data.clientName}`);
    } finally {
      setLoadingInvoice(false);
    }
  };

  const handleSelectTemplate = (nextId: InvoiceTemplateId) => {
    setDraft((prev) => applyTemplateMeta(prev, nextId, selectedDetail));
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("template", nextId);
      window.history.replaceState({}, "", url.toString());
    }
    toast.success(`Switched design to ${TEMPLATE_MAP[nextId].label}`);
  };

  const handleWatermarkImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please upload a valid image file (PNG, JPG, WebP, SVG).");
      return;
    }
    if (file.size > 1.5 * 1024 * 1024) {
      toast.error("Watermark image must be 1.5 MB or smaller.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        patchDraft({
          showWatermark: true,
          watermarkMode: "image",
          watermarkImageUrl: reader.result,
          watermarkOpacity: draft.watermarkOpacity < 0.08 ? 0.12 : draft.watermarkOpacity,
        });
        toast.success("Watermark image applied.");
      }
    };
    reader.onerror = () => toast.error("Failed to read image file.");
    reader.readAsDataURL(file);
  };

  const handleReset = () => {
    if (selectedDetail) {
      setDraft(buildInitialStudioDraft(selectedDetail, branding, draft.templateId));
      if (typeof window !== "undefined") {
        window.localStorage.removeItem(`cnit-invoice-studio-${selectedDetail.id}`);
      }
      toast.success("Reset text & layout to original invoice data.");
    } else {
      setDraft(buildBlankStudioDraft(branding, draft.templateId));
      if (typeof window !== "undefined") {
        window.localStorage.removeItem("cnit-invoice-studio-blank");
      }
      toast.success("Cleared A4 Studio draft.");
    }
  };

  const buildShareSummary = () => {
    const total = draft.rows.reduce((s, r) => s + (Number(r.amount) || 0), 0);
    const lines = [
      `${draft.docHeading}: ${draft.invoiceNoValue || "Draft"}`,
      draft.clientName ? `Client: ${draft.clientName}` : null,
      selectedDetail?.title ? `Subject: ${selectedDetail.title}` : null,
      `Design: ${activeMeta.label}`,
      `Total: ${formatCurrency(total || selectedDetail?.totalAmount || 0, currency)}`,
      selectedDetail ? `Paid: ${formatCurrency(selectedDetail.paidAmount, currency)}` : null,
      selectedDetail ? `Due: ${formatCurrency(selectedDetail.dueAmount, currency)}` : null,
      draft.dateValue ? `Date: ${draft.dateValue}` : null,
    ].filter(Boolean);
    return lines.join("\n");
  };

  const getShareUrl = () => {
    if (typeof window === "undefined") return "";
    const url = new URL(
      selectedDetail
        ? `/finance/invoices/${selectedDetail.id}/print`
        : "/finance/invoices/studio",
      window.location.origin
    );
    url.searchParams.set("template", draft.templateId);
    return url.toString();
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(getShareUrl());
      setCopiedLink(true);
      toast.success("Invoice studio link copied!");
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      toast.error("Could not copy link.");
    }
  };

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(`${buildShareSummary()}\n${getShareUrl()}`);
      toast.success("Invoice summary copied to clipboard!");
    } catch {
      toast.error("Could not copy summary.");
    }
  };

  const handleShareWhatsApp = () => {
    const text = encodeURIComponent(`${buildShareSummary()}\n\n${getShareUrl()}`);
    const cleanedPhone = (selectedDetail?.client.phone ?? "").replace(/[^\d]/g, "");
    const target = cleanedPhone
      ? `https://wa.me/${cleanedPhone}?text=${text}`
      : `https://wa.me/?text=${text}`;
    window.open(target, "_blank", "noopener,noreferrer");
  };

  const handleShareEmail = () => {
    const subject = encodeURIComponent(
      `${draft.docHeading} ${draft.invoiceNoValue || ""} ${draft.clientName ? `— ${draft.clientName}` : ""}`.trim()
    );
    const body = encodeURIComponent(`${buildShareSummary()}\n\nLink: ${getShareUrl()}`);
    const to = encodeURIComponent(selectedDetail?.client.email ?? "");
    window.location.href = `mailto:${to}?subject=${subject}&body=${body}`;
  };

  const handleNativeShare = async () => {
    if (!navigator.share) return;
    try {
      await navigator.share({
        title: `${draft.docHeading} ${draft.invoiceNoValue || "Draft"}`,
        text: buildShareSummary(),
        url: getShareUrl(),
      });
    } catch {
      // User cancelled share dialog
    }
  };

  const handleDownloadPdf = async () => {
    if (!selectedDetail) {
      toast.info("Use Print / Save A4 PDF to export a blank or custom A4 invoice.");
      return;
    }
    setPdfBusy(true);
    try {
      if (draft.templateId === "official_receipt") {
        await downloadV2ReceiptPdf(selectedDetail);
        toast.success(`Downloaded RCP-${selectedDetail.invoiceNumber}.pdf`);
      } else {
        await downloadV2InvoicePdf(selectedDetail);
        toast.success(`Downloaded ${selectedDetail.invoiceNumber}.pdf`);
      }
    } catch (err: unknown) {
      console.error(err);
      toast.error("Failed to generate PDF.");
    } finally {
      setPdfBusy(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  // Keep current selectedDetail visible inside the dropdown even if it's already paid/not in due list
  const selectValue = selectedDetail?.id ?? "__blank";
  const currentInDueList = selectedDetail
    ? dueInvoices.some((d) => d.id === selectedDetail.id)
    : true;

  return (
    <div className="space-y-4">
      {/* Studio Control Bar (Hidden in Print) */}
      <div
        data-print-hide="true"
        className="relative overflow-hidden rounded-2xl border border-primary/15 bg-card/70 backdrop-blur-sm p-4 shadow-sm space-y-3.5"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-14 -top-14 h-36 w-36 rounded-full bg-primary/10 blur-3xl"
        />

        {/* Line 1: Tall Purple Icon Back + Title (Client/Subject + INV Badge below) | Zoom, Reset, Share, Print */}
        <div className="relative flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex items-stretch gap-3 min-w-0">
            <Button
              asChild
              size="icon"
              className="self-stretch min-h-[48px] h-auto w-11 rounded-xl gradient-primary text-primary-foreground border-0 shadow-elegant hover:opacity-95 transition-opacity shrink-0 cursor-pointer"
            >
              <Link href="/finance/invoices" aria-label="Back to Invoices" title="Back to Invoices">
                <ArrowLeft className="h-4.5 w-4.5" />
              </Link>
            </Button>
            <div className="min-w-0 flex flex-col justify-center space-y-0.5">
              <h1 className="text-lg sm:text-xl font-bold tracking-tight leading-tight">
                A4 Invoice Studio
              </h1>
              <p className="text-xs text-muted-foreground truncate">
                {selectedDetail
                  ? `${selectedDetail.clientName} · ${selectedDetail.title}`
                  : "Blank A4 template — select a due invoice or type directly on the page"}
              </p>
              {selectedDetail && (
                <div className="pt-0.5">
                  <Badge
                    variant="outline"
                    className="font-mono text-[10px] rounded-full bg-primary/10 text-primary border-primary/20 px-2 py-0"
                  >
                    {selectedDetail.invoiceNumber}
                  </Badge>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Zoom Controls */}
            <div className="inline-flex items-center rounded-xl border border-border/60 bg-background/70 p-0.5">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8 rounded-lg cursor-pointer"
                disabled={zoom <= MIN_ZOOM}
                onClick={() => setZoom((z) => clampZoom(z - ZOOM_STEP))}
                aria-label="Zoom out"
                title="Zoom out (Ctrl + Scroll)"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </Button>
              <button
                type="button"
                onClick={() => setZoom(0.85)}
                title="Reset zoom to 85% (Ctrl + Scroll to zoom)"
                className="px-2 font-mono tabular-nums text-[11px] font-semibold hover:text-primary cursor-pointer"
              >
                {Math.round(zoom * 100)}%
              </button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8 rounded-lg cursor-pointer"
                disabled={zoom >= MAX_ZOOM}
                onClick={() => setZoom((z) => clampZoom(z + ZOOM_STEP))}
                aria-label="Zoom in"
                title="Zoom in (Ctrl + Scroll)"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </Button>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 rounded-xl px-3 text-xs cursor-pointer"
              onClick={handleReset}
              title="Reset edits back to default"
            >
              <RotateCcw className="mr-1.5 h-3.5 w-3.5" /> Reset
            </Button>

            {/* Share Dropdown */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-9 rounded-xl px-3 text-xs cursor-pointer"
                >
                  <Share2 className="mr-1.5 h-3.5 w-3.5" /> Share
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56 rounded-xl">
                <DropdownMenuLabel className="text-xs">Share &amp; Export</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => void handleCopyLink()} className="cursor-pointer">
                  {copiedLink ? (
                    <Check className="mr-2 h-4 w-4 text-emerald-500" />
                  ) : (
                    <Link2 className="mr-2 h-4 w-4" />
                  )}
                  Copy Studio Link
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => void handleCopySummary()}
                  className="cursor-pointer"
                >
                  <Copy className="mr-2 h-4 w-4" /> Copy Invoice Summary
                </DropdownMenuItem>
                <DropdownMenuItem onClick={handleShareWhatsApp} className="cursor-pointer">
                  <MessageCircle className="mr-2 h-4 w-4 text-emerald-600" /> Send via WhatsApp
                </DropdownMenuItem>
                <DropdownMenuItem onClick={handleShareEmail} className="cursor-pointer">
                  <Mail className="mr-2 h-4 w-4 text-primary" /> Send via Email
                </DropdownMenuItem>
                {canNativeShare && (
                  <DropdownMenuItem
                    onClick={() => void handleNativeShare()}
                    className="cursor-pointer"
                  >
                    <Share2 className="mr-2 h-4 w-4" /> System Share…
                  </DropdownMenuItem>
                )}
                {selectedDetail && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      disabled={pdfBusy}
                      onClick={() => void handleDownloadPdf()}
                      className="cursor-pointer"
                    >
                      <Download className="mr-2 h-4 w-4" /> Download Standard PDF
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>

            <Button
              type="button"
              size="sm"
              onClick={handlePrint}
              className="h-9 rounded-xl px-4 text-xs font-semibold gradient-primary text-primary-foreground shadow-elegant hover:opacity-95 transition-opacity cursor-pointer"
            >
              <Printer className="mr-1.5 h-3.5 w-3.5" /> Print / Save A4 PDF
            </Button>
          </div>
        </div>

        {/* Line 2: Stacked Dropdowns (Client & Service + Subject Design) | Watermark, Date Line, Due/Paid Bar */}
        <div className="relative flex flex-col lg:flex-row lg:items-end justify-between gap-3 pt-3 border-t border-border/50">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full lg:w-auto lg:min-w-[540px]">
            {/* Dynamic Client & Service (Due Invoices) Dropdown */}
            <div className="space-y-1">
              <Label
                htmlFor="studio-client-service"
                className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5"
              >
                Client &amp; Service
                {loadingInvoice && <Loader2 className="h-3 w-3 animate-spin text-primary" />}
              </Label>
              <Select
                value={selectValue}
                disabled={loadingInvoice}
                onValueChange={(v) => void handleSelectClientInvoice(v)}
              >
                <SelectTrigger
                  id="studio-client-service"
                  className="h-9 rounded-xl w-full bg-background/80 text-xs font-medium"
                >
                  <SelectValue placeholder="Select due client & service" />
                </SelectTrigger>
                <SelectContent className="rounded-xl max-w-[400px]">
                  <SelectItem value="__blank" className="cursor-pointer">
                    <span className="text-muted-foreground">— Blank / Empty Sheet —</span>
                  </SelectItem>
                  {selectedDetail && !currentInDueList && (
                    <SelectItem value={selectedDetail.id} className="cursor-pointer">
                      {selectedDetail.clientName} — {selectedDetail.serviceName || selectedDetail.title} ({selectedDetail.invoiceNumber})
                    </SelectItem>
                  )}
                  {dueInvoices.length === 0 ? (
                    <div className="px-2.5 py-2 text-[11px] text-muted-foreground">
                      No due invoices found.
                    </div>
                  ) : (
                    dueInvoices.map((inv) => (
                      <SelectItem key={inv.id} value={inv.id} className="cursor-pointer">
                        <div className="flex items-center justify-between gap-3 w-full">
                          <span className="truncate">
                            {inv.clientName} — {inv.serviceName || inv.title}
                          </span>
                          <span className="shrink-0 font-mono text-[10px] text-rose-600 dark:text-rose-400">
                            {formatCurrency(inv.dueAmount, inv.currency)} due
                          </span>
                        </div>
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>

            {/* Subject Design Dropdown (Label Above) */}
            <div className="space-y-1">
              <Label
                htmlFor="studio-subject-design"
                className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
              >
                Subject Design
              </Label>
              <Select
                value={draft.templateId}
                onValueChange={(v) => handleSelectTemplate(v as InvoiceTemplateId)}
              >
                <SelectTrigger
                  id="studio-subject-design"
                  className="h-9 rounded-xl w-full bg-background/80 text-xs font-medium"
                >
                  <SelectValue placeholder="Choose invoice subject design" />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  {INVOICE_TEMPLATES.map((tpl) => {
                    const Icon = TEMPLATE_ICONS[tpl.id];
                    return (
                      <SelectItem key={tpl.id} value={tpl.id} className="cursor-pointer">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: tpl.defaultColor }}
                          />
                          <Icon className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                          <span>{tpl.label}</span>
                        </div>
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Right Controls: Color Picker Stacked Directly Above Watermark, Date Line, Due Payment */}
          <div className="flex flex-col items-start lg:items-end gap-2 shrink-0">
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-border/60 bg-background/75 px-2.5 py-1.5">
              <Palette className="h-3.5 w-3.5 text-muted-foreground mr-0.5" />
              {STUDIO_COLOR_PRESETS.map((preset) => {
                const active = draft.accentColor.toLowerCase() === preset.hex.toLowerCase();
                return (
                  <button
                    key={preset.hex}
                    type="button"
                    title={preset.name}
                    aria-label={`Set color ${preset.name}`}
                    onClick={() => patchDraft({ accentColor: preset.hex })}
                    className={cn(
                      "h-5 w-5 rounded-full transition-transform cursor-pointer border",
                      active
                        ? "scale-110 ring-2 ring-offset-2 ring-offset-background ring-foreground/40 border-white"
                        : "border-black/10 hover:scale-110"
                    )}
                    style={{ backgroundColor: preset.hex }}
                  />
                );
              })}
              <label
                title="Custom hex color"
                className="relative flex items-center gap-1 ml-1 pl-1.5 border-l border-border/60 cursor-pointer"
              >
                <input
                  type="color"
                  value={draft.accentColor}
                  onChange={(e) => patchDraft({ accentColor: e.target.value })}
                  aria-label="Pick custom accent color"
                  className="h-5 w-5 rounded cursor-pointer border-0 bg-transparent p-0"
                />
                <span className="font-mono text-[10px] uppercase text-muted-foreground hidden sm:inline">
                  {draft.accentColor}
                </span>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2">
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant={draft.showWatermark ? "secondary" : "outline"}
                  size="sm"
                  className="h-9 rounded-xl px-3 text-xs cursor-pointer"
                >
                  <Droplets className="mr-1.5 h-3.5 w-3.5" />
                  Watermark
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-80 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold">Watermark Settings</p>
                    <p className="text-[11px] text-muted-foreground">
                      Use custom text or upload a logo/image.
                    </p>
                  </div>
                  <Switch
                    checked={draft.showWatermark}
                    onCheckedChange={(checked) => patchDraft({ showWatermark: checked })}
                    aria-label="Toggle watermark"
                  />
                </div>

                {/* Mode Switch: Text | Image */}
                <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted/60 p-1">
                  <button
                    type="button"
                    onClick={() => patchDraft({ watermarkMode: "text" })}
                    className={cn(
                      "flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition-all cursor-pointer",
                      draft.watermarkMode === "text"
                        ? "bg-background text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <Type className="h-3.5 w-3.5" /> Text
                  </button>
                  <button
                    type="button"
                    onClick={() => patchDraft({ watermarkMode: "image" })}
                    className={cn(
                      "flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition-all cursor-pointer",
                      draft.watermarkMode === "image"
                        ? "bg-background text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <ImagePlus className="h-3.5 w-3.5" /> Image
                  </button>
                </div>

                {draft.watermarkMode === "text" ? (
                  <div className="space-y-1.5">
                    <Label htmlFor="wm-text" className="text-xs">
                      Watermark Text
                    </Label>
                    <Input
                      id="wm-text"
                      value={draft.watermarkText}
                      onChange={(e) => patchDraft({ watermarkText: e.target.value })}
                      placeholder="e.g. PAID or CodeNext IT"
                      className="h-9 rounded-xl text-xs"
                    />
                  </div>
                ) : (
                  <div className="space-y-2">
                    <Label className="text-xs">Watermark Image (PNG / JPG / SVG)</Label>
                    {draft.watermarkImageUrl ? (
                      <div className="flex items-center justify-between gap-2 rounded-xl border border-border/60 bg-muted/30 p-2">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={draft.watermarkImageUrl}
                          alt="Watermark preview"
                          className="h-10 w-10 rounded object-contain bg-white p-0.5 border border-border"
                        />
                        <span className="flex-1 text-[11px] text-muted-foreground truncate">
                          Image loaded
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-destructive cursor-pointer"
                          onClick={() => patchDraft({ watermarkImageUrl: null })}
                          aria-label="Remove watermark image"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    ) : null}
                    <label className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-border hover:border-primary/50 hover:bg-primary/5 py-2.5 px-3 text-xs font-medium cursor-pointer transition-colors">
                      <ImagePlus className="h-4 w-4 text-primary" />
                      <span>
                        {draft.watermarkImageUrl ? "Replace Image" : "Upload Watermark Image"}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleWatermarkImageUpload}
                        className="sr-only"
                      />
                    </label>
                  </div>
                )}

                <div className="space-y-2.5 pt-1 border-t border-border/50">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-muted-foreground">Opacity</span>
                      <span className="font-mono tabular-nums font-medium">
                        {Math.round(draft.watermarkOpacity * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0.03"
                      max="0.45"
                      step="0.01"
                      value={draft.watermarkOpacity}
                      onChange={(e) =>
                        patchDraft({ watermarkOpacity: Number(e.target.value) })
                      }
                      aria-label="Watermark opacity"
                      className="w-full accent-primary cursor-pointer"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-muted-foreground">Size</span>
                      <span className="font-mono tabular-nums font-medium">
                        {draft.watermarkSize}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min="40"
                      max="150"
                      step="5"
                      value={draft.watermarkSize}
                      onChange={(e) => patchDraft({ watermarkSize: Number(e.target.value) })}
                      aria-label="Watermark size"
                      className="w-full accent-primary cursor-pointer"
                    />
                  </div>
                </div>
              </PopoverContent>
            </Popover>

            {activeMeta.kind === "letterhead" && (
              <>
                <Button
                  type="button"
                  variant={draft.showDateLine ? "secondary" : "outline"}
                  size="sm"
                  className="h-9 rounded-xl px-3 text-xs cursor-pointer"
                  onClick={() => patchDraft({ showDateLine: !draft.showDateLine })}
                >
                  Date Line
                </Button>
                <Button
                  type="button"
                  variant={draft.showHighlightBar ? "secondary" : "outline"}
                  size="sm"
                  className="h-9 rounded-xl px-3 text-xs cursor-pointer"
                  onClick={() => patchDraft({ showHighlightBar: !draft.showHighlightBar })}
                >
                  {draft.highlightBarLabel || "Due Payment"}
                </Button>
              </>
            )}
            </div>
          </div>
        </div>
      </div>

      {/* Full-Page A4 Paper Desk Canvas (Supports Ctrl + Scroll Zoom) */}
      <div
        ref={stageRef}
        className="a4-stage-wrapper rounded-2xl border border-border/50 bg-muted/40 dark:bg-muted/20 p-4 sm:p-8 flex justify-center overflow-x-auto min-h-[75vh]"
      >
        <div
          className="a4-zoom-frame origin-top transition-transform duration-150"
          style={{
            transform: `scale(${zoom})`,
            marginBottom: `calc((${zoom} - 1) * 297mm)`,
          }}
        >
          {activeMeta.kind === "receipt" ? (
            <ReceiptPaper draft={draft} onChange={patchDraft} />
          ) : (
            <LetterheadInvoicePaper
              draft={draft}
              currency={currency}
              logoUrl={branding.logoUrl}
              onChange={patchDraft}
            />
          )}
        </div>
      </div>
    </div>
  );
}
