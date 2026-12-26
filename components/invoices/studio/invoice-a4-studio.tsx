"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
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
  MessageCircle,
  Palette,
  Pencil,
  Plus,
  Printer,
  QrCode,
  RotateCcw,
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
  getInvoiceDetail,
  type DueStudioInvoiceOption,
  type SerializedInvoiceDetail,
} from "@/app/actions/invoices";
import { getQuoteById } from "@/app/actions/quotes";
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
  type StudioColorPreset,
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

const A4_PX_WIDTH = 794;
const A4_PX_HEIGHT = 1119;
const MIN_ZOOM = 0.32;
const MAX_ZOOM = 1.8;
const ZOOM_STEP = 0.1;
const CUSTOM_COLORS_STORAGE_KEY = "cnit-invoice-custom-colors";
const COLOR_PALETTE_STORAGE_KEY = "cnit-invoice-color-palette";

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

interface InvoiceA4StudioProps {
  detail: SerializedInvoiceDetail | null;
  branding: WorkspaceBrandingInfo;
  dueInvoices: DueStudioInvoiceOption[];
  studioClients?: StudioClientOption[];
  clientWorkItems?: StudioClientWorkItem[];
  initialTemplate?: string | null;
  mode?: "invoice" | "quotation";
}

function applyQuotationLabels(draft: InvoiceStudioDraft): InvoiceStudioDraft {
  return {
    ...draft,
    docHeading: "QUOTATION",
    invoiceNoLabel: "Quote No:",
    dueDateLabel: "Valid Until:",
  };
}

export function InvoiceA4Studio({
  detail: initialDetail,
  branding,
  dueInvoices,
  studioClients = [],
  clientWorkItems = [],
  initialTemplate = null,
  mode = "invoice",
}: InvoiceA4StudioProps) {
  const isQuote = mode === "quotation";
  const backHref = isQuote ? "/finance/quotes" : "/finance/invoices";
  const backLabel = isQuote ? "Back to Quotations" : "Back to Invoices";
  const studioTitle = isQuote ? "A4 Quotation Studio" : "A4 Invoice Studio";
  const storagePrefix = isQuote ? "cnit-quote-studio" : "cnit-invoice-studio";

  const validInitialTemplate = isValidTemplateId(initialTemplate) ? initialTemplate : null;
  const [selectedDetail, setSelectedDetail] = useState<SerializedInvoiceDetail | null>(
    initialDetail
  );
  const [selectedClientId, setSelectedClientId] = useState<string>(
    initialDetail?.clientId || "__blank"
  );
  const [selectedWorkKey, setSelectedWorkKey] = useState<string>(
    initialDetail ? `${isQuote ? "quote" : "invoice"}:${initialDetail.id}` : ""
  );
  const [loadingInvoice, setLoadingInvoice] = useState(false);

  const storageKey = selectedDetail
    ? `${storagePrefix}-${selectedDetail.id}`
    : `${storagePrefix}-blank`;

  const [draft, setDraft] = useState<InvoiceStudioDraft>(() => {
    const base = initialDetail
      ? buildInitialStudioDraft(initialDetail, branding, validInitialTemplate)
      : buildBlankStudioDraft(branding, validInitialTemplate);
    return isQuote ? applyQuotationLabels(base) : base;
  });
  const [mobilePane, setMobilePane] = useState<"preview" | "tools">("preview");
  const [zoom, setZoom] = useState<number>(0.85);
  const [autoZoom, setAutoZoom] = useState<number>(0.85);
  const [hasManualZoom, setHasManualZoom] = useState(false);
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

  // Activate scoped A4 print rules only while Studio is mounted
  useEffect(() => {
    document.body.dataset.a4Print = "true";
    return () => {
      delete document.body.dataset.a4Print;
    };
  }, []);

  // Responsive auto-fit scale for mobile/tablet & narrow screens
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const computeFit = () => {
      const w = el.clientWidth;
      if (w <= 0) return;
      const isNarrow = window.innerWidth < 1024;
      const pad = isNarrow ? 24 : 56;
      const nextFit = clampZoom(Math.min(isNarrow ? 1 : 0.95, (w - pad) / A4_PX_WIDTH));
      setAutoZoom(nextFit);
    };

    computeFit();
    const ro = new ResizeObserver(computeFit);
    ro.observe(el);
    window.addEventListener("resize", computeFit);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", computeFit);
    };
  }, [mobilePane]);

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
  }, [initialDetail, validInitialTemplate, storagePrefix]);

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
  const activeColorIndex = paletteColors.findIndex(
    (p) => p.hex.toLowerCase() === draft.accentColor.toLowerCase()
  );
  const activePresetName =
    activeColorIndex >= 0
      ? paletteColors[activeColorIndex].name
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

  const verifyUrl = selectedDetail
    ? `${origin}/verify/invoice/${selectedDetail.id}`
    : `${origin}/verify/invoice/${encodeURIComponent(draft.invoiceNoValue.trim() || "draft")}`;

  const patchDraft = (patch: Partial<InvoiceStudioDraft>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
  };

  const openAddColorPopover = () => {
    setEditingColorIndex(null);
    setNewColorHex("#7C3AED");
    setNewColorName("");
    setColorPopoverOpen(true);
  };

  const openEditColorPopover = (idx: number) => {
    const target = paletteColors[idx];
    if (!target) return;
    setEditingColorIndex(idx);
    setNewColorHex(target.hex.toUpperCase());
    setNewColorName(target.name);
    setColorPopoverOpen(true);
  };

  const handleSavePaletteColor = () => {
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
      patchDraft({ accentColor: normalized });
      setEditingColorIndex(null);
      setNewColorName("");
      setColorPopoverOpen(false);
      toast.success(`Updated color ${updatedColor.name} (${normalized})`);
      return;
    }

    const alreadyExists = paletteColors.some(
      (c) => c.hex.toLowerCase() === normalized.toLowerCase()
    );
    if (alreadyExists) {
      patchDraft({ accentColor: normalized });
      setColorPopoverOpen(false);
      toast.info(`${normalized} is already in your palette and has been selected.`);
      return;
    }
    const nextColor: StudioColorPreset = {
      name: newColorName.trim() || normalized,
      hex: normalized,
    };
    persistPalette([...paletteColors, nextColor]);
    patchDraft({ accentColor: normalized });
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
    if (draft.accentColor.toLowerCase() === target.hex.toLowerCase()) {
      patchDraft({ accentColor: nextList[0].hex });
    }
    toast.success(`Removed color ${target.name}`);
  };

  const handleRestoreDefaultPalette = () => {
    const defaults = [...STUDIO_COLOR_PRESETS];
    persistPalette(defaults);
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
      setDraft(loadedDraft);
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

  const handleSelectClient = async (clientId: string) => {
    setSelectedClientId(clientId);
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
      setDraft(isQuote ? applyQuotationLabels(cleared) : cleared);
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
      const resetDraft = buildInitialStudioDraft(selectedDetail, branding, draft.templateId);
      setDraft(isQuote ? applyQuotationLabels(resetDraft) : resetDraft);
      if (typeof window !== "undefined") {
        window.localStorage.removeItem(`${storagePrefix}-${selectedDetail.id}`);
      }
      toast.success(
        isQuote
          ? "Reset text & layout to original quotation data."
          : "Reset text & layout to original invoice data."
      );
    } else {
      const blankDraft = buildBlankStudioDraft(branding, draft.templateId);
      setDraft(isQuote ? applyQuotationLabels(blankDraft) : blankDraft);
      if (typeof window !== "undefined") {
        window.localStorage.removeItem(`${storagePrefix}-blank`);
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
          {/* Fixed Header: Fixed-size Purple Back Icon + Title */}
          <div className="relative overflow-hidden border-b border-border/50 p-4 shrink-0">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-10 -top-10 h-24 w-24 rounded-full bg-primary/10 blur-2xl"
            />
            <div className="relative flex items-start gap-3">
              <Button
                asChild
                size="icon"
                className="h-9 w-9 shrink-0 rounded-xl gradient-primary text-primary-foreground border-0 shadow-elegant hover:opacity-95 transition-opacity cursor-pointer"
              >
                <Link href={backHref} aria-label={backLabel} title={backLabel}>
                  <ArrowLeft className="h-4 w-4" />
                </Link>
              </Button>
              <div className="min-w-0 flex-1 space-y-0.5">
                <h1 className="text-base font-bold tracking-tight leading-snug">
                  {studioTitle}
                </h1>
                <p className="text-[11px] text-muted-foreground line-clamp-2 leading-snug">
                  {selectedDetail
                    ? `${selectedDetail.clientName} · ${selectedDetail.title}`
                    : isQuote
                      ? "Blank A4 sheet — select a client or quotation or type on the page"
                      : "Blank A4 sheet — select a due invoice or type on the page"}
                </p>
                {selectedDetail && (
                  <div className="pt-1">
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
          </div>

          {/* Scrollable Tool Controls */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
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
                          {selectedDetail.clientName} — {selectedDetail.serviceName || selectedDetail.title} ({selectedDetail.invoiceNumber})
                        </SelectItem>
                      )}
                      {dueInvoices.map((inv) => (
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
                    <SelectContent className="rounded-xl max-w-[340px]">
                      {activeClientWorkItems.map((item) => {
                        const val = `${item.kind}:${item.id}`;
                        const tag =
                          item.kind === "quote"
                            ? "QT"
                            : item.kind === "invoice"
                              ? "INV"
                              : "PRJ";
                        return (
                          <SelectItem key={val} value={val} className="cursor-pointer">
                            <div className="flex items-center justify-between gap-2 w-full">
                              <span className="truncate">
                                [{tag}] {item.label}
                              </span>
                              <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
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
            </div>

            {/* Subject Design Dropdown */}
            <div className="space-y-1.5">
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
                  const active = draft.accentColor.toLowerCase() === preset.hex.toLowerCase();
                  const light = isLightSwatch(preset.hex);
                  return (
                    <div
                      key={`${preset.hex}-${idx}`}
                      className="relative group flex flex-col items-center gap-1 w-[44px]"
                    >
                      <button
                        type="button"
                        title={`${preset.name} (${preset.hex})`}
                        aria-label={`Set color ${preset.name}`}
                        onClick={() => patchDraft({ accentColor: preset.hex })}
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
                          style={{ backgroundColor: preset.hex }}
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
                        aria-label={`Edit color ${preset.name}`}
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

                {/* + Add / Edit Color Popover */}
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
                      title="Add custom color code"
                      aria-label="Add custom color"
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
                  <PopoverContent align="start" className="w-64 rounded-2xl p-3.5 space-y-3">
                    <div>
                      <p className="text-xs font-semibold">
                        {editingColorIndex !== null ? "Edit Color Circle" : "Add Custom Color"}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Paste a hex code or pick visually to update your palette.
                      </p>
                    </div>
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
                    <Input
                      value={newColorName}
                      onChange={(e) => setNewColorName(e.target.value)}
                      placeholder="Label (optional, e.g. Emerald)"
                      aria-label="Color name"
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

            {/* Zoom & Reset Row */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Preview Zoom
              </span>
              <div className="flex items-center gap-2">
                <div className="flex flex-1 items-center justify-between rounded-xl border border-border/60 bg-background/70 p-0.5">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 rounded-lg cursor-pointer"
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
                    title="Fit to screen (Ctrl + Scroll to zoom)"
                    className="px-2 font-mono tabular-nums text-xs font-semibold hover:text-primary cursor-pointer"
                  >
                    {Math.round(activeZoom * 100)}%
                  </button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 rounded-lg cursor-pointer"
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
                  variant="outline"
                  size="sm"
                  className="h-9 rounded-xl px-3 text-xs cursor-pointer shrink-0"
                  onClick={handleReset}
                  title="Reset edits back to default"
                >
                  <RotateCcw className="mr-1.5 h-3.5 w-3.5" /> Reset
                </Button>
              </div>
            </div>
          </div>

          {/* Fixed Bottom Actions */}
          <div className="border-t border-border/50 bg-card/60 p-3.5 space-y-2 shrink-0">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setMobilePane("preview")}
              className="lg:hidden w-full h-9 rounded-xl text-xs font-semibold cursor-pointer"
            >
              <Eye className="mr-1.5 h-3.5 w-3.5" /> View Updated Invoice
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full h-9 rounded-xl text-xs font-medium cursor-pointer"
                >
                  <Share2 className="mr-1.5 h-3.5 w-3.5" /> Share &amp; Export Options
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-60 rounded-xl">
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
              onClick={handlePrint}
              className="w-full h-10 rounded-xl text-xs font-semibold gradient-primary text-primary-foreground shadow-elegant hover:opacity-95 transition-opacity cursor-pointer"
            >
              <Printer className="mr-1.5 h-4 w-4" /> Print / Save A4 PDF
            </Button>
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
            className="relative shrink-0 overflow-hidden"
            style={{
              width: `${Math.round(A4_PX_WIDTH * activeZoom)}px`,
              height: `${Math.round(A4_PX_HEIGHT * activeZoom)}px`,
            }}
          >
            <div
              className="a4-zoom-frame origin-top-left transition-transform duration-150"
              style={{
                width: `${A4_PX_WIDTH}px`,
                transform: `scale(${activeZoom})`,
              }}
            >
              {activeMeta.kind === "receipt" ? (
                <ReceiptPaper draft={draft} onChange={patchDraft} />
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
    </div>
  );
}
