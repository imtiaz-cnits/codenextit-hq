"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowLeftRight,
  Banknote,
  Check,
  Columns3,
  Copy,
  Download,
  Droplets,
  Eye,
  FileCheck2,
  FileSpreadsheet,
  Globe,
  ImagePlus,
  Layers,
  Link2,
  Loader2,
  Mail,
  Maximize2,
  MessageCircle,
  Minimize2,
  Palette,
  Pencil,
  Plus,
  Printer,
  QrCode,
  RotateCcw,
  Save,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Type,
  Wrench,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { toast } from "sonner";
import {
  createManualInvoice,
  getInvoiceDetail,
  updateInvoice,
  type DueStudioInvoiceOption,
  type SerializedInvoiceDetail,
} from "@/app/actions/invoices";
import { createQuote, getQuoteById, updateQuote } from "@/app/actions/quotes";
import { buildQuoteStudioDetail } from "@/lib/quote-studio";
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
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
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
  buildCssGradient,
  buildInitialStudioDraft,
  isValidTemplateId,
  type GradientStop,
  type InvoiceStudioDraft,
  type InvoiceTemplateId,
  type StudioColorPreset,
  type StudioGradientConfig,
  type WorkspaceBrandingInfo,
} from "@/lib/invoice-templates";
import {
  QUOTATION_TEMPLATES,
  QUOTATION_TEMPLATE_MAP,
  applyQuotationTemplateToDraft,
  buildProposalDraftFromTemplate,
  isValidQuotationTemplateId,
  type QuotationProposalDraft,
  type QuotationTemplateId,
} from "@/lib/quote-templates";
import {
  RecordPaymentDialog,
  type RecordPaymentTarget,
} from "@/components/invoices/record-payment-dialog";
import { downloadV2InvoicePdf, downloadV2ReceiptPdf } from "@/lib/pdf/v2-helpers";
import { cn } from "@/lib/utils";
import { LetterheadInvoicePaper } from "./letterhead-invoice-paper";
import { QuotationLetterheadPaper } from "./quotation-letterhead-paper";
import { ReceiptPaper } from "./receipt-paper";

const QUOTE_TEMPLATE_ICONS: Record<QuotationTemplateId, typeof Globe> = {
  school_sms_proposal: Layers,
  school_website_bundle: Globe,
  school_maintenance_sms: Wrench,
  school_rfid_attendance: FileCheck2,
  ecommerce_growth_proposal: FileSpreadsheet,
};

const TEMPLATE_ICONS: Record<InvoiceTemplateId, typeof Globe> = {
  domain_hosting_sms: Globe,
  milestone_phase: Layers,
  advance_due: FileSpreadsheet,
  monthly_maintenance: Wrench,
  official_receipt: FileCheck2,
};

const A4_PX_WIDTH = 794;
const A4_PX_HEIGHT = 1119;
const MIN_ZOOM = 0.32;
const MAX_ZOOM = 1.8;
const ZOOM_STEP = 0.1;
const CUSTOM_COLORS_STORAGE_KEY = "cnit-invoice-custom-colors";
const COLOR_PALETTE_STORAGE_KEY = "cnit-invoice-color-palette";
const CUSTOM_INVOICE_TEMPLATES_KEY = "cnit-invoice-custom-templates";
const CUSTOM_QUOTE_TEMPLATES_KEY = "cnit-quote-custom-templates";

interface SavedCustomTemplate {
  id: string;
  name: string;
  accentColor: string;
  draft: InvoiceStudioDraft;
  proposal?: QuotationProposalDraft;
  createdAt: string;
}

function parseLooseAmount(raw: string): number {
  const match = raw.replace(/,/g, "").match(/\d+(\.\d+)?/);
  return match ? Number(match[0]) : 0;
}

function clampZoom(value: number): number {
  return Math.round(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value)) * 100) / 100;
}

function normalizeHex(input: string): string | null {
  const raw = input.trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{3}$/.test(raw)) {
    const expanded = raw
      .split("")
      .map((c) => c + c)
      .join("");
    return `#${expanded.toUpperCase()}`;
  }
  if (/^[0-9a-fA-F]{6}$/.test(raw)) {
    return `#${raw.toUpperCase()}`;
  }
  return null;
}

function isLightSwatch(hex: string): boolean {
  const norm = normalizeHex(hex);
  if (!norm) return false;
  const r = parseInt(norm.slice(1, 3), 16);
  const g = parseInt(norm.slice(3, 5), 16);
  const b = parseInt(norm.slice(5, 7), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.72;
}

const DEFAULT_GRADIENT_STOPS: GradientStop[] = [
  { color: "#06B6D4", position: 0 },
  { color: "#4F46E5", position: 100 },
];

const QUICK_GRADIENT_STARTERS: ReadonlyArray<{
  name: string;
  config: StudioGradientConfig;
}> = [
  {
    name: "Sunset",
    config: {
      kind: "linear",
      angle: 135,
      stops: [
        { color: "#F43F5E", position: 0 },
        { color: "#F59E0B", position: 100 },
      ],
    },
  },
  {
    name: "Oceanic",
    config: {
      kind: "linear",
      angle: 135,
      stops: [
        { color: "#06B6D4", position: 0 },
        { color: "#2563EB", position: 100 },
      ],
    },
  },
  {
    name: "Royal",
    config: {
      kind: "linear",
      angle: 135,
      stops: [
        { color: "#4F46E5", position: 0 },
        { color: "#9333EA", position: 100 },
      ],
    },
  },
];

function isLightPreset(preset: StudioColorPreset): boolean {
  if (preset.gradient && preset.gradient.stops.length > 0) {
    const lightCount = preset.gradient.stops.filter((s) => isLightSwatch(s.color)).length;
    return lightCount > preset.gradient.stops.length / 2;
  }
  return isLightSwatch(preset.hex);
}

const emptySubscribe = () => () => {};
const getNativeShareSnapshot = () =>
  typeof navigator !== "undefined" && typeof navigator.share === "function";
const getServerNativeShareSnapshot = () => false;
const getOriginSnapshot = () =>
  typeof window !== "undefined" ? window.location.origin : "https://www.codenextit.com";
const getServerOriginSnapshot = () => "https://www.codenextit.com";

export interface StudioClientOption {
  id: string;
  name: string;
  companyName: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  currency: string;
}

export interface StudioClientWorkItem {
  id: string;
  clientId: string;
  kind: "invoice" | "project" | "quote";
  label: string;
  badge: string;
  currency: string;
  amount: number | null;
}

export interface StudioBillingServiceOption {
  id: string;
  clientId: string;
  name: string;
  billingType: string;
  billingCycle: string | null;
  amount: number;
  nextBillingDate: string | null;
}

interface InvoiceA4StudioProps {
  detail: SerializedInvoiceDetail | null;
  branding: WorkspaceBrandingInfo;
  dueInvoices: DueStudioInvoiceOption[];
  studioClients?: StudioClientOption[];
  clientWorkItems?: StudioClientWorkItem[];
  billingServices?: StudioBillingServiceOption[];
  initialTemplate?: string | null;
  mode?: "invoice" | "quotation";
  autoOpenPayment?: boolean;
}

function applyQuotationLabels(draft: InvoiceStudioDraft): InvoiceStudioDraft {
  return {
    ...draft,
    docHeading: "QUOTATION",
    invoiceNoLabel: "Quote No:",
    dueDateLabel: "Valid Until:",
  };
}

function parseDisplayDateToIso(raw: string | null | undefined, fallbackIso: string): string {
  const s = (raw ?? "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const dmy = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (dmy) {
    const [, dd, mm, yyyy] = dmy;
    return `${yyyy}-${mm.padStart(2, "0")}-${dd.padStart(2, "0")}`;
  }
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, "0")}-${String(parsed.getDate()).padStart(2, "0")}`;
  }
  return fallbackIso;
}

export function InvoiceA4Studio({
  detail: initialDetail,
  branding,
  dueInvoices,
  studioClients = [],
  clientWorkItems = [],
  billingServices = [],
  initialTemplate = null,
  mode = "invoice",
  autoOpenPayment = false,
}: InvoiceA4StudioProps) {
  const router = useRouter();
  const isQuote = mode === "quotation";
  const backHref = isQuote ? "/finance/quotes" : "/finance/invoices";
  const backLabel = isQuote ? "Back to Quotations" : "Back to Invoices";
  const storagePrefix = isQuote ? "cnit-quote-studio" : "cnit-invoice-studio";
  const customTemplatesStorageKey = isQuote
    ? CUSTOM_QUOTE_TEMPLATES_KEY
    : CUSTOM_INVOICE_TEMPLATES_KEY;

  const validInitialTemplate = isValidTemplateId(initialTemplate) ? initialTemplate : null;
  const validInitialQuoteTemplate: QuotationTemplateId = isValidQuotationTemplateId(initialTemplate)
    ? initialTemplate
    : "school_sms_proposal";
  const [selectedDetail, setSelectedDetail] = useState<SerializedInvoiceDetail | null>(
    initialDetail
  );
  const [selectedClientId, setSelectedClientId] = useState<string>(
    initialDetail?.clientId || "__blank"
  );
  const [selectedServiceId, setSelectedServiceId] = useState<string>(
    initialDetail?.serviceId || "__none"
  );
  const [selectedWorkKey, setSelectedWorkKey] = useState<string>(
    initialDetail ? `${isQuote ? "quote" : "invoice"}:${initialDetail.id}` : ""
  );
  const [loadingInvoice, setLoadingInvoice] = useState(false);

  const storageKey = selectedDetail
    ? `${storagePrefix}-${selectedDetail.id}`
    : `${storagePrefix}-blank`;

  const [quoteTemplateId, setQuoteTemplateId] = useState<QuotationTemplateId>(
    validInitialQuoteTemplate
  );
  const [proposal, setProposal] = useState<QuotationProposalDraft>(() =>
    buildProposalDraftFromTemplate(validInitialQuoteTemplate, branding, initialDetail)
  );
  const [customTemplates, setCustomTemplates] = useState<SavedCustomTemplate[]>([]);
  const [activeCustomTemplateId, setActiveCustomTemplateId] = useState<string | null>(null);
  const [saveTemplateOpen, setSaveTemplateOpen] = useState(false);
  const [newTemplateName, setNewTemplateName] = useState("");
  const [deleteTemplateTarget, setDeleteTemplateTarget] =
    useState<SavedCustomTemplate | null>(null);
  const [sidebarColName, setSidebarColName] = useState("");
  const [paymentDialogOpen, setPaymentDialogOpen] = useState<boolean>(() =>
    Boolean(
      !isQuote &&
        autoOpenPayment &&
        initialDetail &&
        initialDetail.dueAmount > 0 &&
        initialDetail.status !== "PAID" &&
        initialDetail.status !== "VOID"
    )
  );
  const [draft, setDraft] = useState<InvoiceStudioDraft>(() => {
    const base = initialDetail
      ? buildInitialStudioDraft(initialDetail, branding, validInitialTemplate)
      : buildBlankStudioDraft(branding, validInitialTemplate);
    if (isQuote) {
      return applyQuotationTemplateToDraft(
        applyQuotationLabels(base),
        validInitialQuoteTemplate,
        initialDetail
      );
    }
    return base;
  });
  const [mobilePane, setMobilePane] = useState<"preview" | "tools">("preview");
  const [fitMode, setFitMode] = useState<"width" | "page">("width");
  const [zoom, setZoom] = useState<number>(0.85);
  const [autoZoom, setAutoZoom] = useState<number>(0.85);
  const [hasManualZoom, setHasManualZoom] = useState(false);
  const [saving, setSaving] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);

  // Editable color palette state (defaults + custom colors, supports edit/remove/restore)
  const [paletteColors, setPaletteColors] = useState<StudioColorPreset[]>(() => [
    ...STUDIO_COLOR_PRESETS,
  ]);
  const [colorPopoverOpen, setColorPopoverOpen] = useState(false);
  const [editingColorIndex, setEditingColorIndex] = useState<number | null>(null);
  const [deleteColorTarget, setDeleteColorTarget] = useState<{
    index: number;
    color: StudioColorPreset;
  } | null>(null);
  const [newColorHex, setNewColorHex] = useState("#7C3AED");
  const [newColorName, setNewColorName] = useState("");
  const [colorMode, setColorMode] = useState<"solid" | "gradient">("solid");
  const [gradKind, setGradKind] = useState<"linear" | "radial">("linear");
  const [gradAngle, setGradAngle] = useState<number>(135);
  const [gradStops, setGradStops] = useState<GradientStop[]>(() => [
    ...DEFAULT_GRADIENT_STOPS.map((s) => ({ ...s })),
  ]);

  const canNativeShare = useSyncExternalStore(
    emptySubscribe,
    getNativeShareSnapshot,
    getServerNativeShareSnapshot
  );
  const origin = useSyncExternalStore(
    emptySubscribe,
    getOriginSnapshot,
    getServerOriginSnapshot
  );
  const hydratedKeyRef = useRef<string | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const paperMeasureRef = useRef<HTMLDivElement | null>(null);
  const [paperHeightPx, setPaperHeightPx] = useState<number>(A4_PX_HEIGHT);

  // Measure actual rendered height so multi-page Quotations never clip in preview or print
  useEffect(() => {
    const el = paperMeasureRef.current;
    if (!el) return;
    const syncHeight = () => {
      const h = el.scrollHeight;
      if (h > 0) setPaperHeightPx(h);
    };
    syncHeight();
    const ro = new ResizeObserver(syncHeight);
    ro.observe(el);
    return () => ro.disconnect();
  }, [isQuote, proposal, draft]);

  // Activate scoped A4 print rules only while Studio is mounted
  useEffect(() => {
    document.body.dataset.a4Print = "true";
    return () => {
      delete document.body.dataset.a4Print;
    };
  }, []);

  // Responsive auto-fit scale (Fit to Width vs Google-style Fit to Full Page)
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const computeFit = () => {
      const w = el.clientWidth;
      if (w <= 0) return;
      const isNarrow = window.innerWidth < 1024;
      const pad = isNarrow ? 24 : 56;
      const widthScale = (w - pad) / A4_PX_WIDTH;
      if (fitMode === "page") {
        const availH = Math.max(360, window.innerHeight - (isNarrow ? 150 : 120));
        const heightScale = availH / A4_PX_HEIGHT;
        setAutoZoom(clampZoom(Math.min(widthScale, heightScale)));
      } else {
        setAutoZoom(clampZoom(Math.min(isNarrow ? 1 : 0.95, widthScale)));
      }
    };

    computeFit();
    const ro = new ResizeObserver(computeFit);
    ro.observe(el);
    window.addEventListener("resize", computeFit);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", computeFit);
    };
  }, [mobilePane, fitMode]);

  const activeZoom = hasManualZoom ? zoom : autoZoom;

  // Ctrl/Cmd + mouse wheel zoom on the A4 desk canvas
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.06 : -0.06;
      setHasManualZoom(true);
      setZoom((prev) => clampZoom(prev + delta));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  // Hydrate saved edits + color palette from localStorage after mount
  useEffect(() => {
    if (typeof window === "undefined") return;
    const timer = window.setTimeout(() => {
      try {
        const rawPalette = window.localStorage.getItem(COLOR_PALETTE_STORAGE_KEY);
        if (rawPalette) {
          const parsedPalette = JSON.parse(rawPalette) as StudioColorPreset[];
          if (Array.isArray(parsedPalette) && parsedPalette.length > 0) {
            const validPalette = parsedPalette.filter(
              (c) =>
                c &&
                typeof c.name === "string" &&
                typeof c.hex === "string" &&
                Boolean(normalizeHex(c.hex))
            );
            if (validPalette.length > 0) setPaletteColors(validPalette);
          }
        } else {
          // Migrate legacy custom colors cleanly if present
          const rawLegacy = window.localStorage.getItem(CUSTOM_COLORS_STORAGE_KEY);
          if (rawLegacy) {
            const parsedLegacy = JSON.parse(rawLegacy) as StudioColorPreset[];
            if (Array.isArray(parsedLegacy)) {
              const validLegacy = parsedLegacy.filter(
                (c) =>
                  c &&
                  typeof c.name === "string" &&
                  typeof c.hex === "string" &&
                  Boolean(normalizeHex(c.hex))
              );
              if (validLegacy.length > 0) {
                setPaletteColors([...STUDIO_COLOR_PRESETS, ...validLegacy]);
              }
            }
          }
        }
      } catch {
        // Ignore corrupt color cache
      }

      try {
        const rawTpls = window.localStorage.getItem(customTemplatesStorageKey);
        if (rawTpls) {
          const parsedTpls = JSON.parse(rawTpls) as SavedCustomTemplate[];
          if (Array.isArray(parsedTpls)) {
            setCustomTemplates(
              parsedTpls.filter(
                (t) =>
                  t &&
                  typeof t.id === "string" &&
                  typeof t.name === "string" &&
                  t.draft &&
                  typeof t.draft === "object"
              )
            );
          }
        }
      } catch {
        // Ignore corrupt custom templates cache
      }

      if (initialDetail && isQuote && !validInitialTemplate) {
        try {
          const savedProp = window.localStorage.getItem(
            `${storagePrefix}-proposal-${initialDetail.id}`
          );
          if (savedProp) {
            const parsedProp = JSON.parse(savedProp) as Partial<QuotationProposalDraft>;
            if (parsedProp && typeof parsedProp === "object") {
              setProposal((prev) => ({ ...prev, ...parsedProp }));
            }
          }
        } catch {
          // Ignore corrupt proposal cache
        }
      }

      if (initialDetail && !validInitialTemplate) {
        try {
          const saved = window.localStorage.getItem(`${storagePrefix}-${initialDetail.id}`);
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
              const safeWatermarkMode =
                parsed.watermarkMode === "logo" ||
                parsed.watermarkMode === "text" ||
                parsed.watermarkMode === "image"
                  ? parsed.watermarkMode
                  : undefined;
              setDraft((prev) => ({
                ...prev,
                ...parsed,
                ...(safeWatermarkMode ? { watermarkMode: safeWatermarkMode } : {}),
                ...(sanitizedRows ? { rows: sanitizedRows } : {}),
                footerNote:
                  parsed.footerNote ??
                  "This invoice generated from software, doesn't need any sign or authorization.",
                paidDateValue: parsed.paidDateValue ?? prev.paidDateValue,
                showQrCode: parsed.showQrCode ?? true,
              }));
            }
          }
        } catch {
          // Ignore corrupt draft cache
        }
      }
      hydratedKeyRef.current = initialDetail
        ? `${storagePrefix}-${initialDetail.id}`
        : `${storagePrefix}-blank`;
    }, 0);
    return () => window.clearTimeout(timer);
  }, [initialDetail, validInitialTemplate, storagePrefix, customTemplatesStorageKey, isQuote]);

  // Persist edits softly to localStorage once hydrated (zero DB mutation)
  useEffect(() => {
    if (typeof window === "undefined" || hydratedKeyRef.current !== storageKey) return;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(draft));
      if (isQuote) {
        window.localStorage.setItem(
          `${storagePrefix}-proposal-${selectedDetail?.id ?? "blank"}`,
          JSON.stringify(proposal)
        );
      }
    } catch {
      // Ignore quota errors (e.g., large watermark images)
    }
  }, [storageKey, draft, proposal, isQuote, storagePrefix, selectedDetail?.id]);

  const activeMeta = TEMPLATE_MAP[draft.templateId];
  const currency = selectedDetail?.currency ?? "BDT";
  const activeColorIndex = paletteColors.findIndex((p) => {
    if (draft.customGradient) {
      return Boolean(p.gradient && buildCssGradient(p.gradient) === draft.customGradient);
    }
    return !p.gradient && p.hex.toLowerCase() === draft.accentColor.toLowerCase();
  });
  const activePresetName =
    activeColorIndex >= 0
      ? paletteColors[activeColorIndex].name
      : draft.customGradient
        ? "Custom Gradient"
        : draft.accentColor.toUpperCase();
  const isDefaultPalette =
    paletteColors.length === STUDIO_COLOR_PRESETS.length &&
    paletteColors.every(
      (c, i) =>
        c.name === STUDIO_COLOR_PRESETS[i].name &&
        c.hex.toLowerCase() === STUDIO_COLOR_PRESETS[i].hex.toLowerCase()
    );

  const persistPalette = (nextList: StudioColorPreset[]) => {
    setPaletteColors(nextList);
    try {
      window.localStorage.setItem(COLOR_PALETTE_STORAGE_KEY, JSON.stringify(nextList));
    } catch {
      // Ignore storage errors
    }
  };

  const companyWebsiteRaw = branding.website?.trim() || "https://www.codenextit.com";
  const companyWebsiteUrl = companyWebsiteRaw.startsWith("http")
    ? companyWebsiteRaw
    : `https://${companyWebsiteRaw}`;
  const verifyUrl =
    !isQuote && selectedDetail && selectedDetail.status !== "DRAFT"
      ? `${origin}/verify/invoice/${selectedDetail.id}`
      : companyWebsiteUrl;

  const patchDraft = (patch: Partial<InvoiceStudioDraft>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
  };

  const patchProposal = (patch: Partial<QuotationProposalDraft>) => {
    setProposal((prev) => ({ ...prev, ...patch }));
  };

  const persistCustomTemplates = (next: SavedCustomTemplate[]) => {
    setCustomTemplates(next);
    try {
      window.localStorage.setItem(customTemplatesStorageKey, JSON.stringify(next));
    } catch {
      toast.error("Storage limit reached while saving template.");
    }
  };

  const handleSaveAsTemplate = () => {
    const cleanName = newTemplateName.trim();
    if (!cleanName) {
      toast.error("Please enter a template name.");
      return;
    }
    const id = `custom-${Date.now()}`;
    const snapshot: SavedCustomTemplate = {
      id,
      name: cleanName,
      accentColor: draft.accentColor,
      draft: JSON.parse(JSON.stringify(draft)) as InvoiceStudioDraft,
      ...(isQuote
        ? { proposal: JSON.parse(JSON.stringify(proposal)) as QuotationProposalDraft }
        : {}),
      createdAt: new Date().toISOString(),
    };
    persistCustomTemplates([...customTemplates, snapshot]);
    setActiveCustomTemplateId(id);
    setNewTemplateName("");
    setSaveTemplateOpen(false);
    toast.success(`Saved template "${cleanName}"!`);
  };

  const handleConfirmDeleteTemplate = () => {
    if (!deleteTemplateTarget) return;
    const next = customTemplates.filter((t) => t.id !== deleteTemplateTarget.id);
    persistCustomTemplates(next);
    if (activeCustomTemplateId === deleteTemplateTarget.id) {
      setActiveCustomTemplateId(null);
    }
    toast.success(`Removed template "${deleteTemplateTarget.name}".`);
    setDeleteTemplateTarget(null);
  };

  const handlePaymentRecorded = async () => {
    if (!selectedDetail) return;
    const res = await getInvoiceDetail(selectedDetail.id);
    if (res.ok) {
      setSelectedDetail(res.data);
      const rebuilt = buildInitialStudioDraft(res.data, branding, draft.templateId);
      setDraft((prev) => ({
        ...rebuilt,
        accentColor: prev.accentColor,
        customGradient: prev.customGradient,
        showWatermark: prev.showWatermark,
        watermarkMode: prev.watermarkMode,
        watermarkText: prev.watermarkText,
        watermarkImageUrl: prev.watermarkImageUrl,
        watermarkOpacity: prev.watermarkOpacity,
        watermarkSize: prev.watermarkSize,
        showQrCode: prev.showQrCode,
      }));
    }
    router.refresh();
  };

  const paymentTarget: RecordPaymentTarget | null =
    !isQuote &&
    selectedDetail &&
    selectedDetail.dueAmount > 0 &&
    selectedDetail.status !== "PAID" &&
    selectedDetail.status !== "VOID"
      ? {
          id: selectedDetail.id,
          invoiceNumber: selectedDetail.invoiceNumber,
          clientName: selectedDetail.clientName,
          currency: selectedDetail.currency,
          dueAmount: selectedDetail.dueAmount,
        }
      : null;

  const liveGradientConfig: StudioGradientConfig = {
    kind: gradKind,
    angle: gradAngle,
    stops: gradStops.map((s) => ({
      color: normalizeHex(s.color) ?? "#4F46E5",
      position: s.position,
    })),
  };
  const liveGradientCss = buildCssGradient(liveGradientConfig);

  const openAddColorPopover = () => {
    setEditingColorIndex(null);
    setColorMode("solid");
    setNewColorHex("#7C3AED");
    setNewColorName("");
    setGradKind("linear");
    setGradAngle(135);
    setGradStops(DEFAULT_GRADIENT_STOPS.map((s) => ({ ...s })));
    setColorPopoverOpen(true);
  };

  const openEditColorPopover = (idx: number) => {
    const target = paletteColors[idx];
    if (!target) return;
    setEditingColorIndex(idx);
    setNewColorHex(target.hex.toUpperCase());
    setNewColorName(target.name);
    if (target.gradient) {
      setColorMode("gradient");
      setGradKind(target.gradient.kind);
      setGradAngle(target.gradient.angle);
      setGradStops(target.gradient.stops.map((s) => ({ ...s })));
    } else {
      setColorMode("solid");
      setGradKind("linear");
      setGradAngle(135);
      setGradStops([
        { color: target.hex.toUpperCase(), position: 0 },
        { color: "#4F46E5", position: 100 },
      ]);
    }
    setColorPopoverOpen(true);
  };

  const updateGradStop = (idx: number, patch: Partial<GradientStop>) => {
    setGradStops((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  };

  const addGradStop = () => {
    setGradStops((prev) => {
      if (prev.length >= 5) return prev;
      const last = prev[prev.length - 1];
      return [
        ...prev,
        { color: last?.color === "#9333EA" ? "#EC4899" : "#9333EA", position: 50 },
      ];
    });
  };

  const removeGradStop = (idx: number) => {
    setGradStops((prev) => (prev.length <= 2 ? prev : prev.filter((_, i) => i !== idx)));
  };

  const flipGradStops = () => {
    setGradStops((prev) =>
      prev.map((s) => ({
        ...s,
        position: Math.max(0, Math.min(100, 100 - s.position)),
      }))
    );
  };

  const handleSavePaletteColor = () => {
    if (colorMode === "gradient") {
      const normalizedStops = gradStops.map((s) => ({
        color: normalizeHex(s.color) ?? "",
        position: Math.max(0, Math.min(100, Math.round(s.position))),
      }));
      if (normalizedStops.some((s) => !s.color)) {
        toast.error("Please enter valid hex color codes for all gradient stops.");
        return;
      }
      const nextGrad: StudioGradientConfig = {
        kind: gradKind,
        angle: ((Math.round(gradAngle) % 360) + 360) % 360,
        stops: normalizedStops,
      };
      const cssGrad = buildCssGradient(nextGrad);
      const repHex = normalizedStops[0].color;
      const nextPreset: StudioColorPreset = {
        name: newColorName.trim() || "Gradient",
        hex: repHex,
        gradient: nextGrad,
      };

      if (editingColorIndex !== null && paletteColors[editingColorIndex]) {
        const nextList = paletteColors.map((c, idx) =>
          idx === editingColorIndex ? nextPreset : c
        );
        persistPalette(nextList);
        patchDraft({ accentColor: repHex, customGradient: cssGrad });
        setEditingColorIndex(null);
        setNewColorName("");
        setColorPopoverOpen(false);
        toast.success(`Updated gradient ${nextPreset.name}`);
        return;
      }

      persistPalette([...paletteColors, nextPreset]);
      patchDraft({ accentColor: repHex, customGradient: cssGrad });
      setNewColorName("");
      setColorPopoverOpen(false);
      toast.success(`Added gradient ${nextPreset.name}`);
      return;
    }

    const normalized = normalizeHex(newColorHex);
    if (!normalized) {
      toast.error("Please enter a valid hex color code (e.g. #7C3AED).");
      return;
    }

    if (editingColorIndex !== null && paletteColors[editingColorIndex]) {
      const updatedColor: StudioColorPreset = {
        name: newColorName.trim() || normalized,
        hex: normalized,
      };
      const nextList = paletteColors.map((c, idx) =>
        idx === editingColorIndex ? updatedColor : c
      );
      persistPalette(nextList);
      patchDraft({ accentColor: normalized, customGradient: null });
      setEditingColorIndex(null);
      setNewColorName("");
      setColorPopoverOpen(false);
      toast.success(`Updated color ${updatedColor.name} (${normalized})`);
      return;
    }

    const alreadyExists = paletteColors.some(
      (c) => !c.gradient && c.hex.toLowerCase() === normalized.toLowerCase()
    );
    if (alreadyExists) {
      patchDraft({ accentColor: normalized, customGradient: null });
      setColorPopoverOpen(false);
      toast.info(`${normalized} is already in your palette and has been selected.`);
      return;
    }
    const nextColor: StudioColorPreset = {
      name: newColorName.trim() || normalized,
      hex: normalized,
    };
    persistPalette([...paletteColors, nextColor]);
    patchDraft({ accentColor: normalized, customGradient: null });
    setNewColorName("");
    setColorPopoverOpen(false);
    toast.success(`Added color ${nextColor.name} (${normalized})`);
  };

  const requestRemovePaletteColor = (idx: number) => {
    const target = paletteColors[idx];
    if (!target) return;
    if (paletteColors.length <= 1) {
      toast.error("At least one color swatch is required.");
      return;
    }
    setDeleteColorTarget({ index: idx, color: target });
  };

  const confirmRemovePaletteColor = () => {
    if (!deleteColorTarget) return;
    const { index: idx, color: target } = deleteColorTarget;
    setDeleteColorTarget(null);
    if (paletteColors.length <= 1) {
      toast.error("At least one color swatch is required.");
      return;
    }
    const nextList = paletteColors.filter((_, i) => i !== idx);
    persistPalette(nextList);
    const removedMatchesActive = target.gradient
      ? draft.customGradient === buildCssGradient(target.gradient)
      : !draft.customGradient && draft.accentColor.toLowerCase() === target.hex.toLowerCase();
    if (removedMatchesActive) {
      const fallback = nextList[0];
      patchDraft({
        accentColor: fallback.hex,
        customGradient: fallback.gradient ? buildCssGradient(fallback.gradient) : null,
      });
    }
    toast.success(`Removed ${target.gradient ? "gradient" : "color"} ${target.name}`);
  };

  const handleRestoreDefaultPalette = () => {
    const defaults = [...STUDIO_COLOR_PRESETS];
    persistPalette(defaults);
    patchDraft({ accentColor: defaults[0].hex, customGradient: null });
    try {
      window.localStorage.removeItem(COLOR_PALETTE_STORAGE_KEY);
      window.localStorage.removeItem(CUSTOM_COLORS_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    toast.success("Restored default 5 theme colors.");
  };

  const activeClientWorkItems =
    selectedClientId && selectedClientId !== "__blank"
      ? clientWorkItems.filter((item) => item.clientId === selectedClientId)
      : [];

  const applyClientAndProjectDraft = (
    client: StudioClientOption,
    projectItem?: StudioClientWorkItem | null
  ) => {
    setSelectedDetail(null);
    const freshBlank = buildBlankStudioDraft(branding, draft.templateId);
    const nextRows = projectItem
      ? [
          {
            id: `proj-${projectItem.id}`,
            slOrDate: "01",
            title: projectItem.label,
            description: projectItem.badge || "Project / Service scope",
            note: "",
            serviceType: projectItem.badge.toUpperCase().slice(0, 18) || "PROJECT",
            amount: projectItem.amount !== null ? projectItem.amount : 0,
          },
        ]
      : freshBlank.rows;

    const nextDraft: InvoiceStudioDraft = {
      ...freshBlank,
      accentColor: draft.accentColor,
      watermarkMode: draft.watermarkMode,
      watermarkImageUrl: draft.watermarkImageUrl,
      watermarkOpacity: draft.watermarkOpacity,
      watermarkSize: draft.watermarkSize,
      showWatermark: draft.showWatermark,
      clientName: client.companyName || client.name,
      clientContact: client.name,
      clientPhone: client.phone || "",
      clientAddress: client.address || "",
      clientMetaLine: client.phone || client.email || freshBlank.clientMetaLine,
      clientRefLine: projectItem
        ? `Subject Reference: ${projectItem.label}`
        : freshBlank.clientRefLine,
      rows: nextRows,
    };
    setDraft(isQuote ? applyQuotationLabels(nextDraft) : nextDraft);
    if (isQuote) {
      setProposal((prev) => ({
        ...prev,
        recipientName: [client.companyName || client.name, client.address]
          .filter((s): s is string => Boolean(s && s.trim()))
          .join(", "),
        pricingRows: projectItem
          ? [
              {
                id: `proj-${projectItem.id}`,
                title: projectItem.label,
                subtitle: projectItem.badge || "Project / Service scope",
                amountText:
                  projectItem.amount !== null
                    ? `${Math.round(projectItem.amount).toLocaleString("en-US")}/-`
                    : "0/-",
                billingNote: projectItem.currency || "BDT",
              },
            ]
          : prev.pricingRows,
      }));
    }
    hydratedKeyRef.current = `${storagePrefix}-blank`;
  };

  const handleSelectClientQuote = async (quoteId: string) => {
    setLoadingInvoice(true);
    try {
      const res = await getQuoteById(quoteId);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      const mapped = buildQuoteStudioDetail(res.data);
      setSelectedDetail(mapped);
      const loadedDraft = applyQuotationLabels(
        buildInitialStudioDraft(mapped, branding, null)
      );
      setDraft(
        isQuote
          ? applyQuotationTemplateToDraft(loadedDraft, quoteTemplateId, mapped)
          : loadedDraft
      );
      if (isQuote) {
        setProposal(buildProposalDraftFromTemplate(quoteTemplateId, branding, mapped));
      }
      hydratedKeyRef.current = `${storagePrefix}-${mapped.id}`;
      toast.success(`Loaded ${mapped.invoiceNumber} — ${mapped.clientName}`);
    } finally {
      setLoadingInvoice(false);
    }
  };

  const handleSelectWorkItem = async (workKey: string) => {
    setSelectedWorkKey(workKey);
    const sep = workKey.indexOf(":");
    if (sep === -1) return;
    const kind = workKey.slice(0, sep);
    const targetId = workKey.slice(sep + 1);

    if (kind === "quote") {
      await handleSelectClientQuote(targetId);
      return;
    }

    if (kind === "invoice") {
      await handleSelectClientInvoice(targetId);
      return;
    }

    const client = studioClients.find((c) => c.id === selectedClientId);
    const item = clientWorkItems.find((w) => w.kind === "project" && w.id === targetId);
    if (client && item) {
      applyClientAndProjectDraft(client, item);
      toast.success(`Loaded ${client.companyName} — ${item.label}`);
    }
  };

  const activeClientServices = useMemo(
    () =>
      selectedClientId && selectedClientId !== "__blank"
        ? billingServices.filter((s) => s.clientId === selectedClientId)
        : [],
    [billingServices, selectedClientId]
  );

  const handleSelectClient = async (clientId: string) => {
    setSelectedClientId(clientId);
    setSelectedServiceId("__none");
    setSelectedWorkKey("");
    if (clientId === "__blank") {
      await handleSelectClientInvoice("__blank");
      return;
    }

    const client = studioClients.find((c) => c.id === clientId);
    if (!client) return;

    const items = clientWorkItems.filter((item) => item.clientId === clientId);
    if (items.length === 1) {
      const only = items[0];
      const key = `${only.kind}:${only.id}`;
      setSelectedWorkKey(key);
      if (only.kind === "quote") {
        await handleSelectClientQuote(only.id);
      } else if (only.kind === "invoice") {
        await handleSelectClientInvoice(only.id);
      } else {
        applyClientAndProjectDraft(client, only);
        toast.success(`Loaded ${client.companyName} — ${only.label}`);
      }
      return;
    }

    if (items.length === 0) {
      applyClientAndProjectDraft(client, null);
      toast.success(`Loaded client ${client.companyName || client.name}`);
      return;
    }

    // Multiple projects/invoices/quotes under this client — fill client details and let user pick from the second dropdown
    applyClientAndProjectDraft(client, null);
    toast.info(
      `Select a ${isQuote ? "quotation or project" : "project or invoice"} for ${client.companyName || client.name}.`
    );
  };

  const handleSelectClientInvoice = async (invoiceId: string) => {
    if (invoiceId === "__blank") {
      setSelectedDetail(null);
      setSelectedServiceId("__none");
      const freshBlank = buildBlankStudioDraft(branding, draft.templateId);
      const cleared: InvoiceStudioDraft = {
        ...freshBlank,
        accentColor: draft.accentColor,
        watermarkMode: draft.watermarkMode,
        watermarkImageUrl: draft.watermarkImageUrl,
        watermarkOpacity: draft.watermarkOpacity,
        watermarkSize: draft.watermarkSize,
        showWatermark: draft.showWatermark,
      };
      setDraft(
        isQuote
          ? applyQuotationTemplateToDraft(
              applyQuotationLabels(cleared),
              quoteTemplateId,
              null
            )
          : cleared
      );
      if (isQuote) {
        setProposal(buildProposalDraftFromTemplate(quoteTemplateId, branding, null));
      }
      hydratedKeyRef.current = `${storagePrefix}-blank`;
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
      setSelectedServiceId(res.data.serviceId || "__none");
      const loadedDraft = buildInitialStudioDraft(res.data, branding, null);
      setDraft(loadedDraft);
      hydratedKeyRef.current = `cnit-invoice-studio-${res.data.id}`;
      toast.success(`Loaded ${res.data.invoiceNumber} — ${res.data.clientName}`);
    } finally {
      setLoadingInvoice(false);
    }
  };

  const handleSelectTemplate = (rawValue: string) => {
    if (rawValue.startsWith("custom:")) {
      const cid = rawValue.slice("custom:".length);
      const found = customTemplates.find((t) => t.id === cid);
      if (!found) return;
      setActiveCustomTemplateId(cid);
      setDraft(JSON.parse(JSON.stringify(found.draft)) as InvoiceStudioDraft);
      toast.success(`Loaded saved template "${found.name}"`);
      return;
    }
    const nextId = rawValue as InvoiceTemplateId;
    setActiveCustomTemplateId(null);
    setDraft((prev) => applyTemplateMeta(prev, nextId, selectedDetail));
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("template", nextId);
      window.history.replaceState({}, "", url.toString());
    }
    toast.success(`Switched design to ${TEMPLATE_MAP[nextId].label}`);
  };

  const handleSelectQuotationTemplate = (rawValue: string) => {
    if (rawValue.startsWith("custom:")) {
      const cid = rawValue.slice("custom:".length);
      const found = customTemplates.find((t) => t.id === cid);
      if (!found) return;
      setActiveCustomTemplateId(cid);
      setDraft(JSON.parse(JSON.stringify(found.draft)) as InvoiceStudioDraft);
      if (found.proposal) {
        setProposal(JSON.parse(JSON.stringify(found.proposal)) as QuotationProposalDraft);
        setQuoteTemplateId(found.proposal.templateId);
      }
      toast.success(`Loaded saved template "${found.name}"`);
      return;
    }
    const nextId = rawValue as QuotationTemplateId;
    setActiveCustomTemplateId(null);
    setQuoteTemplateId(nextId);
    setDraft((prev) =>
      applyQuotationTemplateToDraft(prev, nextId, selectedDetail)
    );
    setProposal(buildProposalDraftFromTemplate(nextId, branding, selectedDetail));
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("template", nextId);
      window.history.replaceState({}, "", url.toString());
    }
    toast.success(`Switched proposal to ${QUOTATION_TEMPLATE_MAP[nextId].label}`);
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
      const resetDraft = buildInitialStudioDraft(selectedDetail, branding, draft.templateId);
      setDraft(isQuote ? applyQuotationLabels(resetDraft) : resetDraft);
      if (isQuote) {
        setProposal(
          buildProposalDraftFromTemplate(quoteTemplateId, branding, selectedDetail)
        );
      }
      if (typeof window !== "undefined") {
        window.localStorage.removeItem(`${storagePrefix}-${selectedDetail.id}`);
        window.localStorage.removeItem(`${storagePrefix}-proposal-${selectedDetail.id}`);
      }
      toast.success(
        isQuote
          ? "Reset text & layout to original quotation data."
          : "Reset text & layout to original invoice data."
      );
    } else {
      const blankDraft = buildBlankStudioDraft(branding, draft.templateId);
      setDraft(isQuote ? applyQuotationLabels(blankDraft) : blankDraft);
      if (isQuote) {
        setProposal(buildProposalDraftFromTemplate(quoteTemplateId, branding, null));
      }
      if (typeof window !== "undefined") {
        window.localStorage.removeItem(`${storagePrefix}-blank`);
        window.localStorage.removeItem(`${storagePrefix}-proposal-blank`);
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
    const basePath = isQuote
      ? selectedDetail
        ? `/finance/quotes/${selectedDetail.id}/print`
        : "/finance/quotes/studio"
      : selectedDetail
        ? `/finance/invoices/${selectedDetail.id}/print`
        : "/finance/invoices/studio";
    const url = new URL(basePath, origin);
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
    const text = encodeURIComponent(`${buildShareSummary()}\n\nVerify: ${verifyUrl}`);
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
    const body = encodeURIComponent(`${buildShareSummary()}\n\nVerify: ${verifyUrl}`);
    const to = encodeURIComponent(selectedDetail?.client.email ?? "");
    window.location.href = `mailto:${to}?subject=${subject}&body=${body}`;
  };

  const handleNativeShare = async () => {
    if (!navigator.share) return;
    try {
      await navigator.share({
        title: `${draft.docHeading} ${draft.invoiceNoValue || "Draft"}`,
        text: buildShareSummary(),
        url: verifyUrl,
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

  const handleSave = async () => {
    if (saving) return;
    const todayIso = new Date().toISOString().slice(0, 10);
    const plus7Iso = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
    const issueDate = parseDisplayDateToIso(draft.dateValue, todayIso);
    const dueDate = parseDisplayDateToIso(draft.dueDateValue, plus7Iso);
    const cleanTitle = (
      draft.subjectBannerTitle
        .replace(/^SUBJECT\s*\/\s*PROJECT:\s*/i, "")
        .trim() ||
      selectedDetail?.title ||
      draft.rows[0]?.title ||
      (isQuote ? "Quotation Proposal" : "Service Invoice")
    ).slice(0, 191);

    const items = isQuote
      ? proposal.templateId === "ecommerce_growth_proposal"
        ? proposal.phases
            .flatMap((phase) =>
              phase.rows.map((r) => ({
                description: `${r.category} (${phase.title.replace(/^[A-Z]\.\s*/, "")})`.slice(0, 255),
                quantity: 1,
                unitPrice: Math.max(0, parseLooseAmount(r.cost)),
              }))
            )
            .filter((it) => it.description.length > 0)
        : proposal.pricingRows
            .map((r) => ({
              description: (r.title.trim() || r.subtitle.trim() || "Offering Item").slice(0, 255),
              quantity: 1,
              unitPrice: Math.max(0, parseLooseAmount(r.amountText)),
            }))
            .filter((it) => it.description.length > 0)
      : draft.rows
          .map((r) => ({
            description: (r.title.trim() || r.description.trim() || "Service Item").slice(0, 255),
            quantity: draft.showQtyColumn ? (Number(r.quantity) > 0 ? Number(r.quantity) : 1) : 1,
            unitPrice: Math.max(0, Number(r.amount) || 0),
          }))
          .filter((it) => it.description.length > 0);

    if (items.length === 0) {
      toast.error("Add at least one line item before saving.");
      return;
    }

    const totalCheck = items.reduce((s, it) => s + it.unitPrice * it.quantity, 0);
    const resolvedClientId =
      selectedDetail?.clientId && selectedDetail.clientId !== ""
        ? selectedDetail.clientId
        : selectedClientId !== "__blank"
          ? selectedClientId
          : "";

    setSaving(true);
    try {
      if (isQuote) {
        const isExistingQuote =
          Boolean(selectedDetail?.id) && selectedWorkKey.startsWith("quote:");
        if (isExistingQuote && selectedDetail) {
          const res = await updateQuote({
            id: selectedDetail.id,
            clientId: resolvedClientId || null,
            projectId: selectedDetail.serviceId || null,
            title: cleanTitle,
            currency,
            taxRate: selectedDetail.taxRate ?? 0,
            status: "SENT",
            issuedAt: issueDate,
            validUntil: dueDate,
            notes: proposal.closingNote || draft.thankYouText || null,
            items,
          });
          if (!res.ok) {
            toast.error(res.error);
            return;
          }
          toast.success(`Quotation ${selectedDetail.invoiceNumber} updated!`);
        } else {
          const res = await createQuote({
            clientId: resolvedClientId || null,
            title: cleanTitle,
            currency,
            taxRate: 0,
            status: "DRAFT",
            issuedAt: issueDate,
            validUntil: dueDate,
            notes: proposal.closingNote || draft.thankYouText || null,
            items,
          });
          if (!res.ok) {
            toast.error(res.error);
            return;
          }
          const fetched = await getQuoteById(res.data.id);
          if (fetched.ok) {
            const mapped = buildQuoteStudioDetail(fetched.data);
            setSelectedDetail(mapped);
            setSelectedWorkKey(`quote:${mapped.id}`);
          }
          patchDraft({ invoiceNoValue: res.data.number });
          toast.success(`Saved quotation ${res.data.number} to Quotations table!`);
        }
        router.refresh();
        return;
      }

      // Invoice Save
      if (!resolvedClientId) {
        toast.error("Please select a client before saving this invoice.");
        return;
      }
      if (totalCheck <= 0) {
        toast.error("Invoice total amount must be greater than 0.");
        return;
      }

      const isExistingInvoice =
        Boolean(selectedDetail?.id) &&
        selectedWorkKey.startsWith("invoice:") &&
        selectedDetail?.status !== "PAID" &&
        selectedDetail?.status !== "VOID";

      if (isExistingInvoice && selectedDetail) {
        const res = await updateInvoice({
          id: selectedDetail.id,
          clientId: resolvedClientId,
          serviceId: selectedServiceId === "__none" ? null : selectedServiceId,
          title: cleanTitle,
          currency,
          discount: 0,
          taxRate: selectedDetail.taxRate ?? 0,
          issueDate,
          dueDate,
          status: selectedDetail.status === "DRAFT" ? "DRAFT" : "SENT",
          advanceBillingCycle: true,
          notes: draft.thankYouText || null,
          items,
        });
        if (!res.ok) {
          toast.error(res.error);
          return;
        }
        const cycleNote = res.data.cycleAdvancedTo
          ? ` Next billing advanced to ${res.data.cycleAdvancedTo}.`
          : "";
        toast.success(`Invoice ${res.data.invoiceNumber} updated!${cycleNote}`);
      } else {
        const res = await createManualInvoice({
          clientId: resolvedClientId,
          serviceId: selectedServiceId === "__none" ? null : selectedServiceId,
          title: cleanTitle,
          currency,
          discount: 0,
          taxRate: 0,
          issueDate,
          dueDate,
          status: "SENT",
          advanceBillingCycle: true,
          notes: draft.thankYouText || null,
          items,
        });
        if (!res.ok) {
          toast.error(res.error);
          return;
        }
        const detailRes = await getInvoiceDetail(res.data.id);
        if (detailRes.ok) {
          setSelectedDetail(detailRes.data);
          setSelectedServiceId(detailRes.data.serviceId || "__none");
          setSelectedWorkKey(`invoice:${detailRes.data.id}`);
        }
        patchDraft({ invoiceNoValue: res.data.invoiceNumber });
        const cycleNote = res.data.cycleAdvancedTo
          ? ` Next billing advanced to ${res.data.cycleAdvancedTo}.`
          : "";
        toast.success(`Saved invoice ${res.data.invoiceNumber} to Invoices table!${cycleNote}`);
      }
      router.refresh();
    } finally {
      setSaving(false);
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
    <div className="space-y-3 lg:space-y-0">
      {/* Mobile / Tablet Quick-Switch Sticky Bar (Instant toggle between Invoice & Tools!) */}
      <div
        data-print-hide="true"
        className="lg:hidden sticky top-[64px] z-20 flex items-center gap-2 rounded-2xl border border-primary/15 bg-card/90 backdrop-blur-md p-2 shadow-sm"
      >
        <Button
          asChild
          size="icon"
          className="h-9 w-9 shrink-0 rounded-xl gradient-primary text-primary-foreground border-0 shadow-sm cursor-pointer"
        >
          <Link href={backHref} aria-label={backLabel} title={backLabel}>
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>

        <div className="grid flex-1 grid-cols-2 gap-1 rounded-xl bg-muted/70 p-1">
          <button
            type="button"
            onClick={() => setMobilePane("preview")}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition-all cursor-pointer",
              mobilePane === "preview"
                ? "bg-background text-primary shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Eye className="h-3.5 w-3.5" /> Preview
          </button>
          <button
            type="button"
            onClick={() => setMobilePane("tools")}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition-all cursor-pointer",
              mobilePane === "tools"
                ? "bg-background text-primary shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" /> Tools
          </button>
        </div>

        <Button
          type="button"
          size="icon"
          onClick={handlePrint}
          aria-label="Print / Save A4 PDF"
          title="Print / Save A4 PDF"
          className="h-9 w-9 shrink-0 rounded-xl gradient-primary text-primary-foreground shadow-sm cursor-pointer"
        >
          <Printer className="h-4 w-4" />
        </Button>
      </div>

      <div className="a4-studio-layout flex flex-col lg:flex-row lg:items-start gap-5">
        {/* LEFT SIDEBAR: Sticky Tools Panel on Desktop, Instant Tab View on Mobile */}
        <aside
          data-print-hide="true"
          className={cn(
            "w-full lg:w-[320px] xl:w-[340px] shrink-0 lg:sticky lg:top-[76px] lg:self-start lg:max-h-[calc(100vh-96px)] flex-col overflow-hidden rounded-2xl border border-primary/15 bg-card/75 backdrop-blur-sm shadow-sm",
            mobilePane === "tools" ? "flex" : "hidden lg:flex"
          )}
        >
          {/* Fixed Header: 1 Single Row — Back + Zoom + Fit to Page / Fit to Width */}
          <div className="relative overflow-hidden border-b border-border/50 px-3 py-2.5 shrink-0">
            <div className="relative flex items-center gap-2">
              <Button
                asChild
                size="icon"
                className="h-9 w-9 shrink-0 rounded-xl gradient-primary text-primary-foreground border-0 shadow-elegant hover:opacity-95 transition-opacity cursor-pointer"
              >
                <Link href={backHref} aria-label={backLabel} title={backLabel}>
                  <ArrowLeft className="h-4 w-4" />
                </Link>
              </Button>

              <div className="flex flex-1 items-center justify-between rounded-xl border border-border/60 bg-background/75 p-0.5 min-w-0">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 rounded-lg cursor-pointer shrink-0"
                  disabled={activeZoom <= MIN_ZOOM}
                  onClick={() => {
                    setHasManualZoom(true);
                    setZoom(clampZoom(activeZoom - ZOOM_STEP));
                  }}
                  aria-label="Zoom out"
                  title="Zoom out (Ctrl + Scroll)"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </Button>
                <button
                  type="button"
                  onClick={() => {
                    setHasManualZoom(false);
                    setZoom(autoZoom);
                  }}
                  title="Reset zoom to fit"
                  className="px-1.5 font-mono tabular-nums text-xs font-semibold hover:text-primary cursor-pointer truncate"
                >
                  {Math.round(activeZoom * 100)}%
                </button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 rounded-lg cursor-pointer shrink-0"
                  disabled={activeZoom >= MAX_ZOOM}
                  onClick={() => {
                    setHasManualZoom(true);
                    setZoom(clampZoom(activeZoom + ZOOM_STEP));
                  }}
                  aria-label="Zoom in"
                  title="Zoom in (Ctrl + Scroll)"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </Button>
              </div>

              <Button
                type="button"
                variant={fitMode === "page" ? "secondary" : "outline"}
                size="icon"
                className="h-9 w-9 shrink-0 rounded-xl cursor-pointer"
                onClick={() => {
                  setHasManualZoom(false);
                  setFitMode((m) => (m === "width" ? "page" : "width"));
                }}
                aria-label={fitMode === "page" ? "Fit to width" : "Fit to page"}
                title={
                  fitMode === "page"
                    ? "Fit to width"
                    : "Fit full A4 page on screen"
                }
              >
                {fitMode === "page" ? (
                  <Minimize2 className="h-4 w-4" />
                ) : (
                  <Maximize2 className="h-4 w-4" />
                )}
              </Button>
            </div>
          </div>

          {/* Scrollable Tool Controls */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {/* Subject / Proposal Design Dropdown (With + Save-as-Template!) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label
                  htmlFor="studio-subject-design"
                  className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
                >
                  {isQuote ? "Proposal Design" : "Subject Design"}
                </Label>
                <Popover open={saveTemplateOpen} onOpenChange={setSaveTemplateOpen}>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      title={`Save current ${isQuote ? "proposal" : "invoice"} as reusable template`}
                      aria-label="Save as template"
                      className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-primary/30 bg-primary/[0.08] text-primary hover:bg-primary/15 transition-colors cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent align="end" className="w-[260px] rounded-2xl p-3.5 space-y-2.5">
                    <div>
                      <p className="text-xs font-semibold">
                        Save as {isQuote ? "Proposal" : "Subject"} Template
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Saves current layout, colors, watermark &amp; content dynamically.
                      </p>
                    </div>
                    <Input
                      value={newTemplateName}
                      onChange={(e) => setNewTemplateName(e.target.value)}
                      placeholder={
                        isQuote ? "e.g. Custom ERP Proposal" : "e.g. Yearly School Hosting"
                      }
                      aria-label="Template name"
                      className="h-9 rounded-xl text-xs"
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleSaveAsTemplate();
                        }
                      }}
                    />
                    <Button
                      type="button"
                      size="sm"
                      onClick={handleSaveAsTemplate}
                      className="w-full h-8 rounded-xl gradient-primary text-primary-foreground text-xs font-semibold cursor-pointer"
                    >
                      <Save className="mr-1.5 h-3.5 w-3.5" /> Save Template
                    </Button>
                  </PopoverContent>
                </Popover>
              </div>
              {isQuote ? (
                <Select
                  value={
                    activeCustomTemplateId
                      ? `custom:${activeCustomTemplateId}`
                      : quoteTemplateId
                  }
                  onValueChange={handleSelectQuotationTemplate}
                >
                  <SelectTrigger
                    id="studio-subject-design"
                    className="h-9 rounded-xl w-full bg-background/80 text-xs font-medium"
                  >
                    <SelectValue placeholder="Choose proposal design" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl">
                    {QUOTATION_TEMPLATES.map((tpl) => {
                      const Icon = QUOTE_TEMPLATE_ICONS[tpl.id];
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
                    {customTemplates.length > 0 && (
                      <>
                        <SelectSeparator />
                        <SelectGroup>
                          <SelectLabel className="text-[10px] uppercase tracking-wider text-muted-foreground">
                            Saved Templates
                          </SelectLabel>
                          {customTemplates.map((ct) => (
                            <SelectItem
                              key={ct.id}
                              value={`custom:${ct.id}`}
                              className="cursor-pointer"
                            >
                              <div className="flex items-center gap-2">
                                <span
                                  className="h-2.5 w-2.5 rounded-full shrink-0 border border-black/10"
                                  style={{ backgroundColor: ct.accentColor }}
                                />
                                <Sparkles className="h-3.5 w-3.5 text-primary shrink-0" />
                                <span className="truncate">{ct.name}</span>
                              </div>
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </>
                    )}
                  </SelectContent>
                </Select>
              ) : (
                <Select
                  value={
                    activeCustomTemplateId
                      ? `custom:${activeCustomTemplateId}`
                      : draft.templateId
                  }
                  onValueChange={handleSelectTemplate}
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
                    {customTemplates.length > 0 && (
                      <>
                        <SelectSeparator />
                        <SelectGroup>
                          <SelectLabel className="text-[10px] uppercase tracking-wider text-muted-foreground">
                            Saved Templates
                          </SelectLabel>
                          {customTemplates.map((ct) => (
                            <SelectItem
                              key={ct.id}
                              value={`custom:${ct.id}`}
                              className="cursor-pointer"
                            >
                              <div className="flex items-center gap-2">
                                <span
                                  className="h-2.5 w-2.5 rounded-full shrink-0 border border-black/10"
                                  style={{ backgroundColor: ct.accentColor }}
                                />
                                <Sparkles className="h-3.5 w-3.5 text-primary shrink-0" />
                                <span className="truncate">{ct.name}</span>
                              </div>
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </>
                    )}
                  </SelectContent>
                </Select>
              )}
              {activeCustomTemplateId && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      const target = customTemplates.find(
                        (t) => t.id === activeCustomTemplateId
                      );
                      if (target) setDeleteTemplateTarget(target);
                    }}
                    className="inline-flex items-center gap-1 text-[10.5px] font-medium text-destructive hover:underline cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" /> Remove saved template
                  </button>
                </div>
              )}
            </div>

            {/* Dynamic Client Dropdown + Conditional Project/Invoice Selector */}
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label
                  htmlFor="studio-client-service"
                  className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5"
                >
                  Client &amp; Service
                  {loadingInvoice && <Loader2 className="h-3 w-3 animate-spin text-primary" />}
                </Label>
                {studioClients.length > 0 ? (
                  <Select
                    value={selectedClientId}
                    disabled={loadingInvoice}
                    onValueChange={(v) => void handleSelectClient(v)}
                  >
                    <SelectTrigger
                      id="studio-client-service"
                      className="h-10 rounded-xl w-full bg-background/80 text-xs font-medium"
                    >
                      <SelectValue placeholder="Select a client" />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl max-w-[340px]">
                      <SelectItem value="__blank" className="cursor-pointer">
                        <span className="text-muted-foreground">— Blank / Empty Sheet —</span>
                      </SelectItem>
                      {studioClients.map((c) => {
                        const count = clientWorkItems.filter((w) => w.clientId === c.id).length;
                        return (
                          <SelectItem key={c.id} value={c.id} className="cursor-pointer">
                            <div className="flex items-center justify-between gap-2 w-full">
                              <span className="truncate">{c.companyName || c.name}</span>
                              {count > 0 && (
                                <span className="shrink-0 font-mono text-[10px] text-primary">
                                  {count}
                                </span>
                              )}
                            </div>
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                ) : (
                  <Select
                    value={selectValue}
                    disabled={loadingInvoice}
                    onValueChange={(v) => void handleSelectClientInvoice(v)}
                  >
                    <SelectTrigger
                      id="studio-client-service"
                      className="h-10 rounded-xl w-full bg-background/80 text-xs font-medium"
                    >
                      <SelectValue placeholder="Select due client & service" />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl max-w-[340px]">
                      <SelectItem value="__blank" className="cursor-pointer">
                        <span className="text-muted-foreground">— Blank / Empty Sheet —</span>
                      </SelectItem>
                      {selectedDetail && !currentInDueList && (
                        <SelectItem value={selectedDetail.id} className="cursor-pointer">
                          {selectedDetail.invoiceNumber} — {selectedDetail.clientName}
                        </SelectItem>
                      )}
                      {dueInvoices.map((inv) => (
                        <SelectItem key={inv.id} value={inv.id} className="cursor-pointer">
                          <div className="flex items-center justify-between gap-3 w-full">
                            <span className="truncate font-mono font-semibold">
                              {inv.invoiceNumber}
                            </span>
                            <span className="shrink-0 font-mono text-[10px] font-semibold text-rose-600 dark:text-rose-400">
                              {formatCurrency(inv.dueAmount, inv.currency)} due
                            </span>
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>

              {studioClients.length > 0 && activeClientWorkItems.length > 1 && (
                <div className="space-y-1.5">
                  <Label
                    htmlFor="studio-client-project"
                    className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
                  >
                    {isQuote ? "Client Quotations & Projects" : "Client Projects & Invoices"} (
                    {activeClientWorkItems.length})
                  </Label>
                  <Select
                    value={selectedWorkKey}
                    disabled={loadingInvoice}
                    onValueChange={(v) => void handleSelectWorkItem(v)}
                  >
                    <SelectTrigger
                      id="studio-client-project"
                      className="h-10 rounded-xl w-full bg-background/80 text-xs font-medium"
                    >
                      <SelectValue
                        placeholder={
                          isQuote
                            ? "Select quotation or project"
                            : "Select project or invoice"
                        }
                      />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl max-w-[320px]">
                      {activeClientWorkItems.map((item) => {
                        const val = `${item.kind}:${item.id}`;
                        const isDue = item.badge.toLowerCase().includes("due");
                        const cleanLabel =
                          item.kind === "invoice"
                            ? item.label.split(" — ")[0]
                            : item.label;
                        return (
                          <SelectItem key={val} value={val} className="cursor-pointer">
                            <div className="flex items-center justify-between gap-2 w-full min-w-0 max-w-[265px]">
                              <span
                                className={cn(
                                  "truncate min-w-0",
                                  item.kind === "invoice" && "font-mono font-semibold"
                                )}
                              >
                                {cleanLabel}
                              </span>
                              <span
                                className={cn(
                                  "shrink-0 font-mono text-[10px] font-semibold",
                                  isDue
                                    ? "text-rose-600 dark:text-rose-400"
                                    : "text-emerald-600 dark:text-emerald-400"
                                )}
                              >
                                {item.badge}
                              </span>
                            </div>
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                </div>
              )}
              {!isQuote && studioClients.length > 0 && selectedClientId !== "__blank" && (
                <div className="space-y-1.5">
                  <Label
                    htmlFor="studio-billing-service"
                    className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
                  >
                    Linked Billing Service (Kill-Switch)
                  </Label>
                  <Select
                    value={selectedServiceId}
                    onValueChange={setSelectedServiceId}
                  >
                    <SelectTrigger
                      id="studio-billing-service"
                      className="h-9 rounded-xl w-full bg-background/80 text-xs font-medium"
                    >
                      <SelectValue placeholder="None — Standalone Invoice" />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl">
                      <SelectItem value="__none" className="cursor-pointer">
                        None — Standalone Invoice
                      </SelectItem>
                      {activeClientServices.map((svc) => (
                        <SelectItem key={svc.id} value={svc.id} className="cursor-pointer">
                          {svc.name}
                          {svc.nextBillingDate ? ` (Next: ${svc.nextBillingDate})` : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>

            {/* Editable Theme Color Palette (Add, Edit, Remove & Restore Defaults) */}
            <div className="space-y-2.5 rounded-xl border border-border/50 bg-background/55 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Palette className="h-3.5 w-3.5" /> Theme Color
                </span>
                <div className="flex items-center gap-1 min-w-0">
                  <span className="text-[11px] font-medium text-foreground truncate">
                    {activePresetName}
                  </span>
                  {!isDefaultPalette && (
                    <button
                      type="button"
                      onClick={handleRestoreDefaultPalette}
                      title="Restore default 5 colors"
                      aria-label="Restore default colors"
                      className="rounded-md p-1 text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors cursor-pointer shrink-0"
                    >
                      <RotateCcw className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-start gap-2.5 pt-0.5">
                {paletteColors.map((preset, idx) => {
                  const presetGradCss = preset.gradient
                    ? buildCssGradient(preset.gradient)
                    : null;
                  const active = presetGradCss
                    ? draft.customGradient === presetGradCss
                    : !draft.customGradient &&
                      draft.accentColor.toLowerCase() === preset.hex.toLowerCase();
                  const light = isLightPreset(preset);
                  return (
                    <div
                      key={`${preset.name}-${preset.hex}-${idx}`}
                      className="relative group flex flex-col items-center gap-1 w-[44px]"
                    >
                      <button
                        type="button"
                        title={
                          presetGradCss
                            ? `${preset.name} (Gradient)`
                            : `${preset.name} (${preset.hex})`
                        }
                        aria-label={`Set ${presetGradCss ? "gradient" : "color"} ${preset.name}`}
                        onClick={() =>
                          patchDraft({
                            accentColor: preset.hex,
                            customGradient: presetGradCss,
                          })
                        }
                        className="cursor-pointer focus:outline-none"
                      >
                        <span
                          className={cn(
                            "h-8 w-8 rounded-full transition-transform flex items-center justify-center border",
                            light ? "border-slate-300 dark:border-slate-500" : "border-black/15",
                            active
                              ? "scale-105 ring-2 ring-offset-2 ring-offset-background ring-primary"
                              : "group-hover:scale-105"
                          )}
                          style={{
                            background: presetGradCss || preset.hex,
                          }}
                        >
                          {active && (
                            <Check
                              className={cn(
                                "h-3.5 w-3.5 stroke-[3]",
                                light ? "text-slate-900" : "text-white"
                              )}
                            />
                          )}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditColorPopover(idx)}
                        title={`Edit ${preset.name}`}
                        aria-label={`Edit ${preset.name}`}
                        className="absolute -left-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-background border border-border text-foreground shadow-sm opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                      >
                        <Pencil className="h-2.5 w-2.5" />
                      </button>
                      <span className="text-[9.5px] leading-none text-muted-foreground truncate max-w-full">
                        {preset.name.split(" ")[0]}
                      </span>
                    </div>
                  );
                })}

                {/* + Add / Edit Solid Color or Figma-style Gradient Popover */}
                <Popover
                  open={colorPopoverOpen}
                  onOpenChange={(open) => {
                    setColorPopoverOpen(open);
                    if (!open) setEditingColorIndex(null);
                  }}
                >
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      onClick={openAddColorPopover}
                      title="Add custom color or gradient"
                      aria-label="Add custom color or gradient"
                      className="group flex flex-col items-center gap-1 cursor-pointer focus:outline-none w-[44px]"
                    >
                      <span className="flex h-8 w-8 items-center justify-center rounded-full border border-dashed border-primary/50 bg-primary/[0.06] text-primary transition-all group-hover:scale-105 group-hover:bg-primary/15">
                        <Plus className="h-4 w-4" />
                      </span>
                      <span className="text-[9.5px] leading-none text-primary font-medium">
                        Add
                      </span>
                    </button>
                  </PopoverTrigger>
                  <PopoverContent align="start" className="w-[305px] rounded-2xl p-3.5 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold">
                          {editingColorIndex !== null
                            ? "Edit Theme Swatch"
                            : "Add Color or Gradient"}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          Create solid colors or Figma-style gradients.
                        </p>
                      </div>
                    </div>

                    {/* Solid / Gradient Toggle */}
                    <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted/60 p-1">
                      <button
                        type="button"
                        onClick={() => setColorMode("solid")}
                        className={cn(
                          "rounded-lg py-1.5 text-[11px] font-semibold transition-all cursor-pointer",
                          colorMode === "solid"
                            ? "bg-background text-primary shadow-sm"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        Solid
                      </button>
                      <button
                        type="button"
                        onClick={() => setColorMode("gradient")}
                        className={cn(
                          "rounded-lg py-1.5 text-[11px] font-semibold transition-all cursor-pointer",
                          colorMode === "gradient"
                            ? "bg-background text-primary shadow-sm"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        Gradient
                      </button>
                    </div>

                    {colorMode === "solid" ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={normalizeHex(newColorHex) ?? "#7C3AED"}
                          onChange={(e) => setNewColorHex(e.target.value.toUpperCase())}
                          aria-label="Pick color"
                          className="h-9 w-11 rounded-lg border border-border bg-transparent p-0.5 cursor-pointer shrink-0"
                        />
                        <Input
                          value={newColorHex}
                          onChange={(e) => setNewColorHex(e.target.value)}
                          placeholder="#7C3AED"
                          aria-label="Hex color code"
                          className="h-9 rounded-xl font-mono text-xs uppercase"
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              handleSavePaletteColor();
                            }
                          }}
                        />
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {/* Live Figma-style Gradient Preview Bar */}
                        <div className="space-y-1.5">
                          <div
                            className="relative h-8 w-full rounded-xl border border-border/60 shadow-inner"
                            style={{ background: liveGradientCss }}
                          >
                            {gradStops.map((stop, sIdx) => (
                              <span
                                key={`marker-${sIdx}`}
                                style={{
                                  left: `${Math.max(4, Math.min(96, stop.position))}%`,
                                  backgroundColor: normalizeHex(stop.color) ?? "#4F46E5",
                                }}
                                className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 h-4 w-4 rounded-full border-2 border-white shadow-md"
                              />
                            ))}
                          </div>
                          {/* Starter Presets */}
                          <div className="flex items-center gap-1.5">
                            {QUICK_GRADIENT_STARTERS.map((starter) => (
                              <button
                                key={starter.name}
                                type="button"
                                onClick={() => {
                                  setGradKind(starter.config.kind);
                                  setGradAngle(starter.config.angle);
                                  setGradStops(starter.config.stops.map((s) => ({ ...s })));
                                  if (!newColorName.trim()) setNewColorName(starter.name);
                                }}
                                className="inline-flex items-center gap-1 rounded-md border border-border/60 bg-muted/30 px-1.5 py-0.5 text-[10px] font-medium hover:bg-muted cursor-pointer"
                              >
                                <span
                                  className="h-2.5 w-2.5 rounded-full"
                                  style={{ background: buildCssGradient(starter.config) }}
                                />
                                {starter.name}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Type (Linear / Radial) & Flip */}
                        <div className="flex items-center gap-1.5">
                          <div className="grid flex-1 grid-cols-2 gap-1 rounded-lg bg-muted/50 p-0.5">
                            <button
                              type="button"
                              onClick={() => setGradKind("linear")}
                              className={cn(
                                "rounded-md py-1 text-[10.5px] font-semibold cursor-pointer",
                                gradKind === "linear"
                                  ? "bg-background text-foreground shadow-sm"
                                  : "text-muted-foreground"
                              )}
                            >
                              Linear
                            </button>
                            <button
                              type="button"
                              onClick={() => setGradKind("radial")}
                              className={cn(
                                "rounded-md py-1 text-[10.5px] font-semibold cursor-pointer",
                                gradKind === "radial"
                                  ? "bg-background text-foreground shadow-sm"
                                  : "text-muted-foreground"
                              )}
                            >
                              Radial
                            </button>
                          </div>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={flipGradStops}
                            title="Reverse gradient stops"
                            className="h-7 px-2 rounded-lg text-[10.5px] cursor-pointer"
                          >
                            <ArrowLeftRight className="h-3 w-3 mr-1" /> Flip
                          </Button>
                        </div>

                        {/* Angle Slider (Linear only) */}
                        {gradKind === "linear" && (
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between text-[10.5px]">
                              <span className="text-muted-foreground font-medium">Angle</span>
                              <span className="font-mono font-semibold text-foreground">
                                {gradAngle}°
                              </span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={360}
                              value={gradAngle}
                              onChange={(e) => setGradAngle(Number(e.target.value))}
                              aria-label="Gradient angle"
                              className="w-full accent-primary cursor-pointer"
                            />
                            <div className="flex items-center gap-1">
                              {[0, 45, 90, 135, 180].map((deg) => (
                                <button
                                  key={deg}
                                  type="button"
                                  onClick={() => setGradAngle(deg)}
                                  className={cn(
                                    "flex-1 rounded-md border py-0.5 text-[10px] font-mono cursor-pointer transition-colors",
                                    gradAngle === deg
                                      ? "border-primary/40 bg-primary/10 text-primary font-semibold"
                                      : "border-border/60 text-muted-foreground hover:bg-muted/60"
                                  )}
                                >
                                  {deg}°
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Multi-Stop Editor (2–5 Stops) */}
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[10.5px] font-medium text-muted-foreground">
                              Color Stops ({gradStops.length}/5)
                            </span>
                            {gradStops.length < 5 && (
                              <button
                                type="button"
                                onClick={addGradStop}
                                className="inline-flex items-center gap-0.5 text-[10.5px] font-semibold text-primary hover:underline cursor-pointer"
                              >
                                <Plus className="h-3 w-3" /> Add Stop
                              </button>
                            )}
                          </div>
                          <div className="space-y-2 max-h-36 overflow-y-auto pr-0.5">
                            {gradStops.map((stop, sIdx) => (
                              <div
                                key={`stop-${sIdx}`}
                                className="flex items-center gap-1.5 rounded-lg border border-border/50 bg-muted/25 p-1.5"
                              >
                                <input
                                  type="color"
                                  value={normalizeHex(stop.color) ?? "#4F46E5"}
                                  onChange={(e) =>
                                    updateGradStop(sIdx, {
                                      color: e.target.value.toUpperCase(),
                                    })
                                  }
                                  aria-label={`Stop ${sIdx + 1} color`}
                                  className="h-7 w-7 rounded border border-border bg-transparent p-0 cursor-pointer shrink-0"
                                />
                                <input
                                  type="text"
                                  value={stop.color}
                                  onChange={(e) =>
                                    updateGradStop(sIdx, { color: e.target.value })
                                  }
                                  aria-label={`Stop ${sIdx + 1} hex`}
                                  className="h-7 w-[68px] rounded-md border border-border/60 bg-background px-1.5 font-mono text-[10.5px] uppercase shrink-0"
                                />
                                <input
                                  type="range"
                                  min={0}
                                  max={100}
                                  value={stop.position}
                                  onChange={(e) =>
                                    updateGradStop(sIdx, {
                                      position: Number(e.target.value),
                                    })
                                  }
                                  aria-label={`Stop ${sIdx + 1} position`}
                                  className="flex-1 min-w-[40px] accent-primary cursor-pointer"
                                />
                                <span className="w-7 text-right font-mono text-[9.5px] text-muted-foreground shrink-0">
                                  {stop.position}%
                                </span>
                                <button
                                  type="button"
                                  disabled={gradStops.length <= 2}
                                  onClick={() => removeGradStop(sIdx)}
                                  aria-label={`Remove stop ${sIdx + 1}`}
                                  className="p-1 text-muted-foreground hover:text-destructive disabled:opacity-30 disabled:pointer-events-none cursor-pointer shrink-0"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}

                    <Input
                      value={newColorName}
                      onChange={(e) => setNewColorName(e.target.value)}
                      placeholder={
                        colorMode === "gradient"
                          ? "Name (e.g. Sunset Pulse)"
                          : "Label (optional, e.g. Emerald)"
                      }
                      aria-label="Color or gradient name"
                      className="h-9 rounded-xl text-xs"
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleSavePaletteColor();
                        }
                      }}
                    />
                    <Button
                      type="button"
                      size="sm"
                      onClick={handleSavePaletteColor}
                      className="w-full h-9 rounded-xl gradient-primary text-primary-foreground text-xs font-semibold cursor-pointer"
                    >
                      {editingColorIndex !== null ? (
                        <>
                          <Check className="mr-1 h-3.5 w-3.5" /> Save Changes
                        </>
                      ) : colorMode === "gradient" ? (
                        <>
                          <Plus className="mr-1 h-3.5 w-3.5" /> Add Gradient
                        </>
                      ) : (
                        <>
                          <Plus className="mr-1 h-3.5 w-3.5" /> Add Color Circle
                        </>
                      )}
                    </Button>
                  </PopoverContent>
                </Popover>
              </div>

              {/* Mobile-friendly Edit / Remove actions for the selected swatch */}
              {activeColorIndex >= 0 && (
                <div className="flex items-center gap-1.5 pt-2 border-t border-border/50">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => openEditColorPopover(activeColorIndex)}
                    className="flex-1 h-7 rounded-lg text-[11px] font-medium cursor-pointer"
                  >
                    <Pencil className="mr-1 h-3 w-3" /> Edit Selected
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={paletteColors.length <= 1}
                    onClick={() => requestRemovePaletteColor(activeColorIndex)}
                    className="flex-1 h-7 rounded-lg text-[11px] font-medium text-destructive border-destructive/25 hover:bg-destructive/10 hover:text-destructive cursor-pointer"
                  >
                    <Trash2 className="mr-1 h-3 w-3" /> Remove
                  </Button>
                </div>
              )}
            </div>

            {/* Watermark Controls (CN Logo / Text / Image) */}
            <div className="space-y-3 rounded-xl border border-border/50 bg-background/55 p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Droplets className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Watermark
                  </span>
                </div>
                <Switch
                  checked={draft.showWatermark}
                  onCheckedChange={(checked) => patchDraft({ showWatermark: checked })}
                  aria-label="Toggle watermark"
                />
              </div>

              {draft.showWatermark && (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-3 gap-1 rounded-lg bg-muted/60 p-1">
                    <button
                      type="button"
                      onClick={() => patchDraft({ watermarkMode: "logo" })}
                      className={cn(
                        "flex items-center justify-center gap-1 rounded-md py-1.5 text-[11px] font-medium transition-all cursor-pointer",
                        draft.watermarkMode === "logo"
                          ? "bg-background text-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      <Sparkles className="h-3 w-3" /> CN
                    </button>
                    <button
                      type="button"
                      onClick={() => patchDraft({ watermarkMode: "text" })}
                      className={cn(
                        "flex items-center justify-center gap-1 rounded-md py-1.5 text-[11px] font-medium transition-all cursor-pointer",
                        draft.watermarkMode === "text"
                          ? "bg-background text-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      <Type className="h-3 w-3" /> Text
                    </button>
                    <button
                      type="button"
                      onClick={() => patchDraft({ watermarkMode: "image" })}
                      className={cn(
                        "flex items-center justify-center gap-1 rounded-md py-1.5 text-[11px] font-medium transition-all cursor-pointer",
                        draft.watermarkMode === "image"
                          ? "bg-background text-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      <ImagePlus className="h-3 w-3" /> Image
                    </button>
                  </div>

                  {draft.watermarkMode === "text" && (
                    <Input
                      value={draft.watermarkText}
                      onChange={(e) => patchDraft({ watermarkText: e.target.value })}
                      placeholder="e.g. PAID or CodeNext IT"
                      aria-label="Watermark text"
                      className="h-8 rounded-lg text-xs"
                    />
                  )}

                  {draft.watermarkMode === "image" && (
                    <div className="space-y-2">
                      {draft.watermarkImageUrl && (
                        <div className="flex items-center justify-between gap-2 rounded-lg border border-border/60 bg-muted/30 p-1.5">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={draft.watermarkImageUrl}
                            alt="Watermark preview"
                            className="h-9 w-9 rounded object-contain bg-white p-0.5 border border-border"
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
                      )}
                      <label className="flex items-center justify-center gap-1.5 rounded-lg border border-dashed border-border hover:border-primary/50 hover:bg-primary/5 py-2 px-3 text-xs font-medium cursor-pointer transition-colors">
                        <ImagePlus className="h-3.5 w-3.5 text-primary" />
                        <span>
                          {draft.watermarkImageUrl ? "Replace Image" : "Upload Image"}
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

                  <div className="space-y-2 pt-1">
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
                </div>
              )}
            </div>

            {/* Customizable Table Columns (Invoice Letterhead Studio Sidebar) */}
            {!isQuote && activeMeta.kind === "letterhead" && (
              <div className="space-y-2.5 rounded-xl border border-border/50 bg-background/55 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <Columns3 className="h-3.5 w-3.5" /> Table Columns
                  </span>
                  <span className="font-mono text-[10.5px] font-semibold text-primary">
                    {1 +
                      (draft.showSlColumn !== false ? 1 : 0) +
                      (draft.showServiceTypeColumn !== false ? 1 : 0) +
                      (draft.showQtyColumn ? 1 : 0) +
                      1 +
                      (draft.showTotalColumn !== false ? 1 : 0) +
                      (draft.customTableColumns?.length ?? 0)}{" "}
                    cols
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <Button
                    type="button"
                    variant={draft.showSlColumn !== false ? "secondary" : "outline"}
                    size="sm"
                    className="h-8 rounded-lg px-2 text-[11px] cursor-pointer"
                    onClick={() =>
                      patchDraft({ showSlColumn: draft.showSlColumn === false })
                    }
                  >
                    SL.
                  </Button>
                  <Button
                    type="button"
                    variant={draft.showServiceTypeColumn !== false ? "secondary" : "outline"}
                    size="sm"
                    className="h-8 rounded-lg px-2 text-[11px] cursor-pointer"
                    onClick={() =>
                      patchDraft({
                        showServiceTypeColumn: draft.showServiceTypeColumn === false,
                      })
                    }
                  >
                    Service Type
                  </Button>
                  <Button
                    type="button"
                    variant={draft.showQtyColumn ? "secondary" : "outline"}
                    size="sm"
                    className="h-8 rounded-lg px-2 text-[11px] cursor-pointer"
                    onClick={() => patchDraft({ showQtyColumn: !draft.showQtyColumn })}
                  >
                    QTY
                  </Button>
                  <Button
                    type="button"
                    variant={draft.showTotalColumn !== false ? "secondary" : "outline"}
                    size="sm"
                    className="h-8 rounded-lg px-2 text-[11px] cursor-pointer"
                    onClick={() =>
                      patchDraft({ showTotalColumn: draft.showTotalColumn === false })
                    }
                  >
                    Total
                  </Button>
                </div>

                {(draft.customTableColumns?.length ?? 0) > 0 && (
                  <div className="space-y-1 pt-1 border-t border-border/40">
                    {draft.customTableColumns?.map((col) => (
                      <div
                        key={col.id}
                        className="flex items-center justify-between gap-2 rounded-lg bg-muted/45 px-2 py-1 text-xs"
                      >
                        <span className="truncate font-medium">{col.label}</span>
                        <button
                          type="button"
                          onClick={() =>
                            patchDraft({
                              customTableColumns: (draft.customTableColumns ?? []).filter(
                                (c) => c.id !== col.id
                              ),
                            })
                          }
                          aria-label={`Remove ${col.label} column`}
                          className="text-muted-foreground hover:text-destructive cursor-pointer shrink-0"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex items-center gap-1.5 pt-1 border-t border-border/40">
                  <Input
                    value={sidebarColName}
                    onChange={(e) => setSidebarColName(e.target.value)}
                    placeholder="Add column (e.g. Duration)"
                    aria-label="Custom column name"
                    className="h-8 rounded-lg text-xs flex-1 min-w-0"
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        const label = sidebarColName.trim();
                        if (!label) return;
                        patchDraft({
                          customTableColumns: [
                            ...(draft.customTableColumns ?? []),
                            { id: `tcol-${Date.now()}`, label },
                          ],
                        });
                        setSidebarColName("");
                      }
                    }}
                  />
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      const label = sidebarColName.trim();
                      if (!label) return;
                      patchDraft({
                        customTableColumns: [
                          ...(draft.customTableColumns ?? []),
                          { id: `tcol-${Date.now()}`, label },
                        ],
                      });
                      setSidebarColName("");
                    }}
                    className="h-8 rounded-lg px-2.5 text-xs shrink-0 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            )}

            {/* Section Toggles (Letterhead only) */}
            {activeMeta.kind === "letterhead" && (
              <div className="space-y-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Display Options
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    variant={draft.showDateLine ? "secondary" : "outline"}
                    size="sm"
                    className="h-9 rounded-xl px-2.5 text-xs cursor-pointer"
                    onClick={() => patchDraft({ showDateLine: !draft.showDateLine })}
                  >
                    Date Line
                  </Button>
                  <Button
                    type="button"
                    variant={draft.showHighlightBar ? "secondary" : "outline"}
                    size="sm"
                    className="h-9 rounded-xl px-2.5 text-xs cursor-pointer truncate"
                    onClick={() => patchDraft({ showHighlightBar: !draft.showHighlightBar })}
                  >
                    {draft.highlightBarLabel || "Due Payment"}
                  </Button>
                  <Button
                    type="button"
                    variant={draft.showQrCode !== false ? "secondary" : "outline"}
                    size="sm"
                    className="col-span-2 h-9 rounded-xl px-2.5 text-xs cursor-pointer"
                    onClick={() => patchDraft({ showQrCode: draft.showQrCode === false })}
                  >
                    <QrCode className="mr-1.5 h-3.5 w-3.5" />
                    QR Code ({draft.showQrCode !== false ? "Visible" : "Hidden"})
                  </Button>
                </div>
              </div>
            )}

          </div>

          {/* Fixed Bottom Actions: Optional Pay + Row 1 (Reset | Share) + Row 2 (Print | Save) */}
          <div className="border-t border-border/50 bg-card/60 p-3.5 space-y-2 shrink-0">
            {paymentTarget && (
              <Button
                type="button"
                onClick={() => setPaymentDialogOpen(true)}
                className="w-full h-9 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm cursor-pointer"
              >
                <Banknote className="mr-1.5 h-4 w-4" />
                Pay / Record Payment ({formatCurrency(paymentTarget.dueAmount, paymentTarget.currency)})
              </Button>
            )}
            <Button
              type="button"
              variant="secondary"
              onClick={() => setMobilePane("preview")}
              className="lg:hidden w-full h-9 rounded-xl text-xs font-semibold cursor-pointer"
            >
              <Eye className="mr-1.5 h-3.5 w-3.5" /> View Updated {isQuote ? "Quotation" : "Invoice"}
            </Button>

            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant="outline"
                className="h-9 rounded-xl text-xs font-medium cursor-pointer"
                onClick={handleReset}
                title="Reset edits back to default"
              >
                <RotateCcw className="mr-1.5 h-3.5 w-3.5" /> Reset
              </Button>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    className="h-9 rounded-xl text-xs font-medium cursor-pointer w-full"
                  >
                    <Share2 className="mr-1.5 h-3.5 w-3.5" /> Share
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-60 rounded-xl">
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
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={handlePrint}
                className="h-10 rounded-xl text-xs font-semibold cursor-pointer"
              >
                <Printer className="mr-1.5 h-4 w-4" /> Print
              </Button>
              <Button
                type="button"
                disabled={saving}
                onClick={() => void handleSave()}
                className="h-10 rounded-xl text-xs font-semibold gradient-primary text-primary-foreground shadow-elegant hover:opacity-95 transition-opacity cursor-pointer"
              >
                {saving ? (
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                ) : (
                  <Save className="mr-1.5 h-4 w-4" />
                )}
                {saving ? "Saving..." : "Save"}
              </Button>
            </div>
          </div>
        </aside>

        {/* RIGHT SIDE: Responsive Auto-Fitted A4 Desk Canvas (Supports Ctrl + Scroll Zoom) */}
        <div
          ref={stageRef}
          className={cn(
            "a4-stage-wrapper flex-1 min-w-0 rounded-2xl border border-border/50 bg-muted/40 dark:bg-muted/20 p-3 sm:p-6 xl:p-8 justify-center overflow-x-auto lg:min-h-[82vh]",
            mobilePane === "preview" ? "flex" : "hidden lg:flex"
          )}
        >
          <div
            className={cn(
              "a4-zoom-outer relative shrink-0",
              isQuote ? "overflow-visible" : "overflow-hidden"
            )}
            style={{
              width: `${Math.round(A4_PX_WIDTH * activeZoom)}px`,
              height: `${Math.round(
                (isQuote ? Math.max(A4_PX_HEIGHT, paperHeightPx) : A4_PX_HEIGHT) * activeZoom
              )}px`,
            }}
          >
            <div
              ref={paperMeasureRef}
              data-multipage={isQuote ? "true" : undefined}
              className="a4-zoom-frame relative origin-top-left transition-transform duration-150"
              style={{
                width: `${A4_PX_WIDTH}px`,
                transform: `scale(${activeZoom})`,
              }}
            >
              {!isQuote && activeMeta.kind === "receipt" ? (
                <ReceiptPaper draft={draft} onChange={patchDraft} />
              ) : isQuote ? (
                <QuotationLetterheadPaper
                  draft={draft}
                  proposal={proposal}
                  onDraftChange={patchDraft}
                  onProposalChange={patchProposal}
                />
              ) : (
                <LetterheadInvoicePaper
                  draft={draft}
                  currency={currency}
                  logoUrl={branding.logoUrl}
                  verifyUrl={verifyUrl}
                  onChange={patchDraft}
                />
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Compact Color Delete Confirmation Dialog */}
      <AlertDialog
        open={Boolean(deleteColorTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteColorTarget(null);
        }}
      >
        <AlertDialogContent className="max-w-[360px] p-4 rounded-2xl space-y-3">
          <AlertDialogHeader className="space-y-1.5">
            <AlertDialogTitle className="text-base">Remove color?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="flex items-center gap-2.5 text-xs text-muted-foreground pt-0.5">
                {deleteColorTarget && (
                  <span
                    className={cn(
                      "h-6 w-6 rounded-full border shrink-0",
                      isLightSwatch(deleteColorTarget.color.hex)
                        ? "border-slate-300 dark:border-slate-500"
                        : "border-black/15"
                    )}
                    style={{ backgroundColor: deleteColorTarget.color.hex }}
                  />
                )}
                <span>
                  Are you sure you want to remove{" "}
                  <strong className="text-foreground">
                    {deleteColorTarget?.color.name}
                  </strong>{" "}
                  ({deleteColorTarget?.color.hex}) from your palette?
                </span>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2 sm:gap-2">
            <AlertDialogCancel className="h-8 rounded-lg text-xs cursor-pointer mt-0">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmRemovePaletteColor}
              className="h-8 rounded-lg text-xs bg-destructive text-destructive-foreground hover:bg-destructive/90 cursor-pointer"
            >
              OK
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Saved Template Delete Confirmation */}
      <AlertDialog
        open={Boolean(deleteTemplateTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTemplateTarget(null);
        }}
      >
        <AlertDialogContent className="max-w-[360px] p-4 rounded-2xl space-y-3">
          <AlertDialogHeader className="space-y-1.5">
            <AlertDialogTitle className="text-base">Remove saved template?</AlertDialogTitle>
            <AlertDialogDescription className="text-xs">
              Are you sure you want to remove{" "}
              <strong className="text-foreground">{deleteTemplateTarget?.name}</strong>?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2 sm:gap-2">
            <AlertDialogCancel className="h-8 rounded-lg text-xs cursor-pointer mt-0">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDeleteTemplate}
              className="h-8 rounded-lg text-xs bg-destructive text-destructive-foreground hover:bg-destructive/90 cursor-pointer"
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Direct Payment Recording inside Studio (e.g. from Services & Billing "Pay" button) */}
      <RecordPaymentDialog
        target={paymentTarget}
        open={paymentDialogOpen}
        onOpenChange={setPaymentDialogOpen}
        onRecorded={() => void handlePaymentRecorded()}
      />
    </div>
  );
}
