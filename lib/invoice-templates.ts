import type { SerializedInvoiceDetail } from "@/app/actions/invoices";

export type InvoiceTemplateId =
  | "domain_hosting_sms"
  | "milestone_phase"
  | "advance_due"
  | "monthly_maintenance"
  | "official_receipt";

export interface InvoiceTemplateMeta {
  id: InvoiceTemplateId;
  label: string;
  shortLabel: string;
  description: string;
  referencePdf: string;
  defaultColor: string;
  kind: "letterhead" | "receipt";
  slColumnLabel: string;
  subtotalLabel: string;
  highlightBarLabel: string | null;
  highlightBarMode: "paid" | "due" | "none";
  showDateUnderInvoiceNo: boolean;
  defaultWatermark: string;
}

export const INVOICE_TEMPLATES: readonly InvoiceTemplateMeta[] = [
  {
    id: "domain_hosting_sms",
    label: "Domain, Hosting & SMS",
    shortLabel: "Domain & Hosting",
    description: "Multi-item dated list with Total & Paid Amount bar (btc-inv-001 style)",
    referencePdf: "btc-inv-001.pdf",
    defaultColor: "#06B6D4",
    kind: "letterhead",
    slColumnLabel: "SL.",
    subtotalLabel: "Subtotal:",
    highlightBarLabel: "Paid Amount",
    highlightBarMode: "paid",
    showDateUnderInvoiceNo: true,
    defaultWatermark: "OPEN NEW DOOR OF POSSIBILITIES",
  },
  {
    id: "milestone_phase",
    label: "Project Phase / Milestone",
    shortLabel: "Phase Payment",
    description: "1st / 2nd / 3rd phase schedule with Paid Amount bar (btc-inv-002 style)",
    referencePdf: "btc-inv-002.pdf",
    defaultColor: "#06B6D4",
    kind: "letterhead",
    slColumnLabel: "SL.",
    subtotalLabel: "Subtotal:",
    highlightBarLabel: "Paid Amount",
    highlightBarMode: "paid",
    showDateUnderInvoiceNo: true,
    defaultWatermark: "OPEN NEW DOOR OF POSSIBILITIES",
  },
  {
    id: "advance_due",
    label: "Software / Advance & Due",
    shortLabel: "Advance & Due",
    description: "Numbered scope invoice with Subtotal & Due Payment bar (riad-door style)",
    referencePdf: "riad-door-inv-001.pdf",
    defaultColor: "#06B6D4",
    kind: "letterhead",
    slColumnLabel: "SL.",
    subtotalLabel: "Subtotal:",
    highlightBarLabel: "Due Payment",
    highlightBarMode: "due",
    showDateUnderInvoiceNo: true,
    defaultWatermark: "OPEN NEW DOOR OF POSSIBILITIES",
  },
  {
    id: "monthly_maintenance",
    label: "Monthly Maintenance / Retainer",
    shortLabel: "Maintenance",
    description: "Clean recurring maintenance fee statement with Subtotal (macs-inv-002 style)",
    referencePdf: "macs-inv-002.pdf",
    defaultColor: "#06B6D4",
    kind: "letterhead",
    slColumnLabel: "SL.",
    subtotalLabel: "Subtotal:",
    highlightBarLabel: "Due Payment",
    highlightBarMode: "none",
    showDateUnderInvoiceNo: true,
    defaultWatermark: "OPEN NEW DOOR OF POSSIBILITIES",
  },
  {
    id: "official_receipt",
    label: "Official Payment Receipt",
    shortLabel: "Receipt",
    description: "Banner header, hero Amount Received card & PAID watermark (RCP style)",
    referencePdf: "RCP-ANSINV-001.pdf",
    defaultColor: "#4F46E5",
    kind: "receipt",
    slColumnLabel: "SL.",
    subtotalLabel: "Invoice total",
    highlightBarLabel: "AMOUNT RECEIVED",
    highlightBarMode: "paid",
    showDateUnderInvoiceNo: true,
    defaultWatermark: "PAID",
  },
] as const;

export const TEMPLATE_MAP: Record<InvoiceTemplateId, InvoiceTemplateMeta> = {
  domain_hosting_sms: INVOICE_TEMPLATES[0],
  milestone_phase: INVOICE_TEMPLATES[1],
  advance_due: INVOICE_TEMPLATES[2],
  monthly_maintenance: INVOICE_TEMPLATES[3],
  official_receipt: INVOICE_TEMPLATES[4],
};

export interface GradientStop {
  color: string;
  position: number;
}

export interface StudioGradientConfig {
  kind: "linear" | "radial";
  angle: number;
  stops: GradientStop[];
}

export interface StudioColorPreset {
  name: string;
  hex: string;
  gradient?: StudioGradientConfig;
}

export function buildCssGradient(gradient: StudioGradientConfig): string {
  const sorted = [...gradient.stops].sort((a, b) => a.position - b.position);
  const stopsStr = sorted
    .map((s) => `${s.color} ${Math.max(0, Math.min(100, Math.round(s.position)))}%`)
    .join(", ");
  if (gradient.kind === "radial") {
    return `radial-gradient(circle at center, ${stopsStr})`;
  }
  const safeAngle = ((Math.round(gradient.angle) % 360) + 360) % 360;
  return `linear-gradient(${safeAngle}deg, ${stopsStr})`;
}

export const STUDIO_COLOR_PRESETS: readonly StudioColorPreset[] = [
  { name: "Tech Cyan", hex: "#06B6D4" },
  { name: "Royal Indigo", hex: "#4F46E5" },
  { name: "Ocean Blue", hex: "#0284C7" },
  { name: "Red", hex: "#FF001F" },
  { name: "White", hex: "#FFFFFF" },
] as const;

export interface WorkspaceBrandingInfo {
  companyName: string;
  tagline: string;
  website: string;
  email: string;
  phone: string;
  address: string;
  logoUrl: string | null;
}

export interface StudioCustomTableColumn {
  id: string;
  label: string;
}

export interface StudioLineRow {
  id: string;
  slOrDate: string;
  title: string;
  description: string;
  note: string;
  serviceType: string;
  quantity?: number;
  amount: number;
  customCells?: Record<string, string>;
}

export interface InvoiceStudioDraft {
  templateId: InvoiceTemplateId;
  accentColor: string;
  customGradient?: string | null;
  showWatermark: boolean;
  watermarkMode: "logo" | "text" | "image";
  watermarkText: string;
  watermarkImageUrl: string | null;
  watermarkOpacity: number;
  watermarkSize: number;

  // Company / Letterhead
  companyLead: string;
  companyMid: string;
  companySuffix: string;
  companyDisplayName: string;
  tagline: string;
  website: string;
  email: string;
  phone: string;
  address: string;

  // Document meta
  docHeading: string;
  invoiceNoLabel: string;
  invoiceNoValue: string;
  dateLabel: string;
  dateValue: string;
  dueDateLabel: string;
  dueDateValue: string;
  statusLabel: string;
  statusValue: string;
  showDateLine: boolean;

  // Modern Subject & Info Card fields
  subjectBannerTitle: string;
  subjectBannerTags: string;
  issuedByHeading: string;
  clientMetaLine: string;
  clientRefLine: string;
  serviceTypeColumnLabel: string;
  totalColumnLabel: string;
  showSlColumn?: boolean;
  showServiceTypeColumn?: boolean;
  showQtyColumn?: boolean;
  showTotalColumn?: boolean;
  qtyColumnLabel?: string;
  customTableColumns?: StudioCustomTableColumn[];
  discountTaxValue: number;
  paidAmountValue: number;
  paymentModeText: string;
  showQrCode: boolean;
  verifyLabel: string;
  thankYouText: string;
  stampText: string;

  // Client block
  toLabel: string;
  clientName: string;
  clientContact: string;
  clientPhone: string;
  clientAddress: string;

  // Letterhead table
  slColumnLabel: string;
  descColumnLabel: string;
  priceColumnLabel: string;
  rows: StudioLineRow[];
  subtotalLabel: string;
  showHighlightBar: boolean;
  highlightBarLabel: string;
  highlightBarValue: number;
  inWordsLabel: string;
  inWordsValue: string;
  paidDateValue: string;
  footerNote: string;
  customerSignLabel: string;
  authorizedSignLabel: string;

  // Receipt fields
  receiptNumber: string;
  receiptStatus: string;
  detailsHeading: string;
  receiptInvoiceLabel: string;
  receiptPaymentDateLabel: string;
  receiptPaymentDateValue: string;
  receiptMethodLabel: string;
  receiptMethodValue: string;
  receiptRefLabel: string;
  receiptRefValue: string;
  amountReceivedLabel: string;
  amountReceivedValue: string;
  amountReceivedFor: string;
  receiptTotalLabel: string;
  receiptTotalValue: string;
  receiptPaidLabel: string;
  receiptPaidValue: string;
  receiptBalanceLabel: string;
  receiptBalanceValue: string;
  ackHeading: string;
  ackBody: string;
  pageFooter: string;
}

export function isValidTemplateId(value: string | null | undefined): value is InvoiceTemplateId {
  return (
    value === "domain_hosting_sms" ||
    value === "milestone_phase" ||
    value === "advance_due" ||
    value === "monthly_maintenance" ||
    value === "official_receipt"
  );
}

export function detectTemplateFromInvoice(
  title: string,
  serviceName?: string | null
): InvoiceTemplateId {
  const hay = `${title} ${serviceName ?? ""}`.toLowerCase();

  if (/\b(receipt|rcp|acknowledgement)\b/.test(hay)) {
    return "official_receipt";
  }
  if (/\b(domain|hosting|bdix|vps|sms|ssl|cpanel|email\s*plan)\b/.test(hay)) {
    return "domain_hosting_sms";
  }
  if (/\b(phase|milestone|installment|1st|2nd|3rd|4th|stage)\b/.test(hay)) {
    return "milestone_phase";
  }
  if (/\b(maintenance|monthly|subscription|retainer|support\s*fee|annual\s*fee|renewal)\b/.test(hay)) {
    return "monthly_maintenance";
  }
  return "advance_due";
}

export function formatDotDate(isoOrDate: string | Date | null | undefined): string {
  if (!isoOrDate) return "";
  const d = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) return String(isoOrDate);
  const parts = new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Asia/Dhaka",
  }).formatToParts(d);
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const year = parts.find((p) => p.type === "year")?.value ?? "2026";
  return `${day}.${month}.${year}`;
}

export function formatSlashAmount(amount: number, currency: string): string {
  if (currency === "USD") {
    return `$${amount.toLocaleString("en-US", {
      minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    })}`;
  }
  return `${Math.round(amount).toLocaleString("en-US")}/-`;
}

export function formatReceiptCurrency(amount: number, currency: string): string {
  const code = currency.toUpperCase() || "BDT";
  return `${code} ${amount.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

const ONES = [
  "",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
  "thirteen",
  "fourteen",
  "fifteen",
  "sixteen",
  "seventeen",
  "eighteen",
  "nineteen",
];

const TENS = [
  "",
  "",
  "twenty",
  "thirty",
  "forty",
  "fifty",
  "sixty",
  "seventy",
  "eighty",
  "ninety",
];

function convertBelowThousand(n: number): string {
  let out = "";
  if (n >= 100) {
    out += `${ONES[Math.floor(n / 100)]} hundred `;
    n %= 100;
  }
  if (n >= 20) {
    out += `${TENS[Math.floor(n / 10)]} `;
    n %= 10;
  }
  if (n > 0) {
    out += `${ONES[n]} `;
  }
  return out.trim();
}

export function amountToWords(amount: number, currency: string = "BDT"): string {
  const rounded = Math.round(Math.max(0, Number.isFinite(amount) ? amount : 0));
  const unit = currency.toUpperCase() === "USD" ? "dollars" : "taka";
  if (rounded === 0) return `Zero ${unit} only.`;

  let remaining = rounded;
  const parts: string[] = [];

  if (currency.toUpperCase() === "BDT") {
    const crore = Math.floor(remaining / 10000000);
    if (crore > 0) {
      parts.push(`${convertBelowThousand(crore)} crore`);
      remaining %= 10000000;
    }
    const lakh = Math.floor(remaining / 100000);
    if (lakh > 0) {
      parts.push(`${convertBelowThousand(lakh)} lakh`);
      remaining %= 100000;
    }
  } else {
    const billion = Math.floor(remaining / 1000000000);
    if (billion > 0) {
      parts.push(`${convertBelowThousand(billion)} billion`);
      remaining %= 1000000000;
    }
    const million = Math.floor(remaining / 1000000);
    if (million > 0) {
      parts.push(`${convertBelowThousand(million)} million`);
      remaining %= 1000000;
    }
  }

  const thousand = Math.floor(remaining / 1000);
  if (thousand > 0) {
    parts.push(`${convertBelowThousand(thousand)} thousand`);
    remaining %= 1000;
  }
  if (remaining > 0) {
    parts.push(convertBelowThousand(remaining));
  }

  const sentence = parts.join(" ").trim();
  const capitalized = sentence.charAt(0).toUpperCase() + sentence.slice(1);
  return `${capitalized} ${unit} only.`;
}

function formatReadableLongDate(isoOrDate: string | null | undefined): string {
  if (!isoOrDate) return "—";
  const d = new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return String(isoOrDate);
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "Asia/Dhaka",
  });
}

function inferServiceType(text: string, templateId: InvoiceTemplateId): string {
  const hay = text.toLowerCase();
  if (/\bdomain\b/.test(hay)) return "DOMAIN";
  if (/\b(hosting|bdix|vps|server|cpanel)\b/.test(hay)) return "HOSTING";
  if (/\bsms\b/.test(hay)) return "SMS SERVICE";
  if (/\b(maintenance|support|retainer|monthly|subscription)\b/.test(hay)) return "MAINTENANCE";
  if (/\b(software|erp|pos|website|web|app|development|milestone|phase)\b/.test(hay)) {
    return "SOFTWARE DEV";
  }
  switch (templateId) {
    case "domain_hosting_sms":
      return "DOMAIN / HOSTING";
    case "milestone_phase":
      return "SOFTWARE DEV";
    case "monthly_maintenance":
      return "MAINTENANCE";
    default:
      return "IT SERVICE";
  }
}

function defaultSubjectBanner(templateId: InvoiceTemplateId): { title: string; tags: string } {
  switch (templateId) {
    case "domain_hosting_sms":
      return {
        title: "SUBJECT / PROJECT: DOMAIN, HOSTING & SMS SERVICES",
        tags: "[Domain]  [Web Hosting]  [Bulk SMS]  [Renewal]",
      };
    case "milestone_phase":
      return {
        title: "SUBJECT / PROJECT: SOFTWARE DEVELOPMENT MILESTONES",
        tags: "[Phase Payment]  [Software Development]  [Deployment]",
      };
    case "monthly_maintenance":
      return {
        title: "SUBJECT / PROJECT: MONTHLY MAINTENANCE & SUPPORT",
        tags: "[Maintenance]  [Server Monitoring]  [Updates]  [Support]",
      };
    default:
      return {
        title: "SUBJECT / PROJECT: IT SERVICES & SOFTWARE DEVELOPMENT",
        tags: "[Domain & Hosting]  [Software Development]  [Bulk SMS]  [Maintenance]",
      };
  }
}

export function applyTemplateMeta(
  draft: InvoiceStudioDraft,
  nextTemplateId: InvoiceTemplateId,
  detail: SerializedInvoiceDetail | null
): InvoiceStudioDraft {
  const meta = TEMPLATE_MAP[nextTemplateId];
  const currency = detail?.currency ?? "BDT";
  const dotDate = detail ? formatDotDate(detail.issueDate) : draft.dateValue;
  const banner = defaultSubjectBanner(nextTemplateId);

  const updatedRows = draft.rows.map((row, idx) => ({
    ...row,
    slOrDate: String(idx + 1).padStart(2, "0"),
    serviceType: row.serviceType || inferServiceType(row.title, nextTemplateId),
  }));

  const rowTotal = updatedRows.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
  const barValue =
    meta.highlightBarMode === "paid"
      ? detail && detail.paidAmount > 0
        ? detail.paidAmount
        : rowTotal
      : meta.highlightBarMode === "due"
        ? detail && detail.dueAmount > 0
          ? detail.dueAmount
          : rowTotal
        : 0;

  return {
    ...draft,
    templateId: nextTemplateId,
    accentColor: meta.defaultColor,
    docHeading: meta.kind === "receipt" ? "RECEIPT" : "INVOICE",
    watermarkText: draft.watermarkMode === "text" ? meta.defaultWatermark : draft.watermarkText,
    watermarkOpacity: meta.kind === "receipt" ? 0.14 : 0.08,
    slColumnLabel: meta.slColumnLabel,
    subtotalLabel: meta.subtotalLabel,
    dateValue: dotDate,
    subjectBannerTitle: detail?.title
      ? `SUBJECT / PROJECT: ${detail.title.toUpperCase()}`
      : banner.title,
    subjectBannerTags: banner.tags,
    showHighlightBar: meta.highlightBarMode !== "none",
    highlightBarLabel: meta.highlightBarLabel ?? "Due Payment",
    highlightBarValue: barValue,
    showDateLine: meta.showDateUnderInvoiceNo,
    rows: updatedRows,
    inWordsValue:
      rowTotal > 0 || barValue > 0
        ? amountToWords(
            meta.highlightBarMode === "due" ? barValue || rowTotal : rowTotal,
            currency
          )
        : "",
  };
}

export function buildBlankStudioDraft(
  branding: WorkspaceBrandingInfo,
  templateOverride?: InvoiceTemplateId | null
): InvoiceStudioDraft {
  const templateId = templateOverride ?? "advance_due";
  const meta = TEMPLATE_MAP[templateId];
  const todayDot = formatDotDate(new Date());
  const banner = defaultSubjectBanner(templateId);

  return {
    templateId,
    accentColor: meta.defaultColor,
    showWatermark: true,
    watermarkMode: meta.kind === "receipt" ? "text" : "logo",
    watermarkText: meta.defaultWatermark,
    watermarkImageUrl: null,
    watermarkOpacity: meta.kind === "receipt" ? 0.14 : 0.08,
    watermarkSize: 100,

    companyLead: "CODE",
    companyMid: "NEXT",
    companySuffix: "IT",
    companyDisplayName: branding.companyName || "CodeNext IT",
    tagline: branding.tagline || "Open New Door of Possibilities",
    website: branding.website || "www.codenextit.com",
    email: branding.email || "codenextit@gmail.com",
    phone: branding.phone || "+880 1788 428 280, +880 1300 793 313",
    address: branding.address || "4th Floor, Hazi Akbar Ali Super Market, A. Hamid Rd, Pabna",

    docHeading: meta.kind === "receipt" ? "RECEIPT" : "INVOICE",
    invoiceNoLabel: "Invoice No:",
    invoiceNoValue: "",
    dateLabel: "Issue Date:",
    dateValue: todayDot,
    dueDateLabel: "Due Date:",
    dueDateValue: "",
    statusLabel: "Status:",
    statusValue: "DRAFT",
    showDateLine: meta.showDateUnderInvoiceNo,

    subjectBannerTitle: banner.title,
    subjectBannerTags: banner.tags,
    issuedByHeading: "ISSUED BY / SERVICE PROVIDER",
    clientMetaLine: "",
    clientRefLine: "",
    serviceTypeColumnLabel: "SERVICE TYPE",
    totalColumnLabel: "TOTAL (BDT)",
    discountTaxValue: 0,
    paidAmountValue: 0,
    paymentModeText: "Bank Transfer / bKash / Digital Pay",
    showQrCode: true,
    verifyLabel: "SCAN TO VERIFY RECEIPT",
    thankYouText: "Thank you for choosing CodeNext IT!",
    stampText: "CodeNext IT",

    toLabel: meta.kind === "receipt" ? "BILL TO" : "BILL TO / CUSTOMER",
    clientName: "",
    clientContact: "",
    clientPhone: "",
    clientAddress: "",

    slColumnLabel: meta.slColumnLabel,
    descColumnLabel: "ITEM DESCRIPTION / SUBJECT DETAILS",
    priceColumnLabel: "PRICE (BDT)",
    rows: [
      {
        id: "blank-row-1",
        slOrDate: "01",
        title: "",
        description: "",
        note: "",
        serviceType: inferServiceType("", templateId),
        amount: 0,
      },
    ],
    subtotalLabel: meta.subtotalLabel,
    showHighlightBar: meta.highlightBarMode !== "none",
    highlightBarLabel: meta.highlightBarLabel ?? "Due Payment",
    highlightBarValue: 0,
    inWordsLabel: "In Words:",
    inWordsValue: "",
    paidDateValue: "",
    footerNote: "This invoice generated from software, doesn't need any sign or authorization.",
    customerSignLabel: "Customer Signature",
    authorizedSignLabel: "Authorized Signature",

    receiptNumber: "",
    receiptStatus: "PAID",
    detailsHeading: "DETAILS",
    receiptInvoiceLabel: "Invoice #",
    receiptPaymentDateLabel: "Payment date",
    receiptPaymentDateValue: "",
    receiptMethodLabel: "Method",
    receiptMethodValue: "",
    receiptRefLabel: "Reference",
    receiptRefValue: "",
    amountReceivedLabel: "AMOUNT RECEIVED",
    amountReceivedValue: "",
    amountReceivedFor: "",
    receiptTotalLabel: "Invoice total",
    receiptTotalValue: "",
    receiptPaidLabel: "Total paid to date",
    receiptPaidValue: "",
    receiptBalanceLabel: "Outstanding balance",
    receiptBalanceValue: "",
    ackHeading: "ACKNOWLEDGEMENT",
    ackBody: "",
    pageFooter: "Page 1 / 1",
  };
}

export function buildInitialStudioDraft(
  detail: SerializedInvoiceDetail,
  branding: WorkspaceBrandingInfo,
  templateOverride?: InvoiceTemplateId | null
): InvoiceStudioDraft {
  const templateId =
    templateOverride ?? detectTemplateFromInvoice(detail.title, detail.serviceName);
  const meta = TEMPLATE_MAP[templateId];
  const dotDate = formatDotDate(detail.issueDate);
  const dueDotDate = formatDotDate(detail.dueDate);
  const latestVerified = detail.payments.find((p) => p.verificationStatus === "VERIFIED");
  const banner = defaultSubjectBanner(templateId);
  const currencyUpper = detail.currency.toUpperCase() || "BDT";

  const rows: StudioLineRow[] =
    detail.items.length > 0
      ? detail.items.map((item, idx) => ({
          id: item.id,
          slOrDate: String(idx + 1).padStart(2, "0"),
          title: item.description,
          description:
            templateId === "advance_due" || templateId === "monthly_maintenance"
              ? "With the discussed requirements and vice versa."
              : detail.serviceName && detail.serviceName !== item.description
                ? detail.serviceName
                : "",
          note:
            templateId === "monthly_maintenance"
              ? detail.title
              : templateId === "advance_due" && idx === 0 && detail.notes
                ? detail.notes
                : "",
          serviceType: inferServiceType(
            `${item.description} ${detail.serviceName ?? ""} ${detail.title}`,
            templateId
          ),
          amount: item.lineTotal,
        }))
      : [
          {
            id: "row-1",
            slOrDate: "01",
            title: detail.serviceName || detail.title,
            description: "With the discussed requirements and vice versa.",
            note: detail.notes || "",
            serviceType: inferServiceType(detail.title, templateId),
            amount: detail.totalAmount,
          },
        ];

  const rowsTotal = rows.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
  const barValue =
    meta.highlightBarMode === "paid"
      ? detail.paidAmount > 0
        ? detail.paidAmount
        : rowsTotal
      : meta.highlightBarMode === "due"
        ? detail.dueAmount > 0
          ? detail.dueAmount
          : rowsTotal
        : 0;

  return {
    templateId,
    accentColor: meta.defaultColor,
    showWatermark: true,
    watermarkMode: meta.kind === "receipt" ? "text" : "logo",
    watermarkText: meta.defaultWatermark,
    watermarkImageUrl: null,
    watermarkOpacity: meta.kind === "receipt" ? 0.14 : 0.08,
    watermarkSize: 100,

    companyLead: "CODE",
    companyMid: "NEXT",
    companySuffix: "IT",
    companyDisplayName: branding.companyName || "CodeNext IT",
    tagline: branding.tagline || "Open New Door of Possibilities",
    website: branding.website || "www.codenextit.com",
    email: branding.email || "codenextit@gmail.com",
    phone: branding.phone || "+880 1788 428 280, +880 1300 793 313",
    address: branding.address || "4th Floor, Hazi Akbar Ali Super Market, A. Hamid Rd, Pabna",

    docHeading: meta.kind === "receipt" ? "RECEIPT" : "INVOICE",
    invoiceNoLabel: "Invoice No:",
    invoiceNoValue: detail.invoiceNumber,
    dateLabel: "Issue Date:",
    dateValue: dotDate,
    dueDateLabel: "Due Date:",
    dueDateValue: dueDotDate,
    statusLabel: "Status:",
    statusValue: detail.status,
    showDateLine: meta.showDateUnderInvoiceNo,

    subjectBannerTitle: `SUBJECT / PROJECT: ${(detail.title || "IT SERVICES & SOFTWARE DEVELOPMENT").toUpperCase()}`,
    subjectBannerTags: detail.serviceName
      ? `[${detail.serviceName}]  ${banner.tags}`
      : banner.tags,
    issuedByHeading: "ISSUED BY / SERVICE PROVIDER",
    clientMetaLine: detail.client.phone
      ? `Phone: ${detail.client.phone}`
      : detail.client.email
        ? `Email: ${detail.client.email}`
        : "",
    clientRefLine: `Subject Reference: ${detail.serviceName || detail.title}`,
    serviceTypeColumnLabel: "SERVICE TYPE",
    totalColumnLabel: `TOTAL (${currencyUpper})`,
    discountTaxValue: Number((detail.tax - detail.discount).toFixed(2)),
    paidAmountValue: detail.paidAmount,
    paymentModeText: latestVerified
      ? `${latestVerified.method.replace(/_/g, " ")} (Verified)`
      : "Bank Transfer / bKash / Digital Pay",
    showQrCode: true,
    verifyLabel: "SCAN TO VERIFY RECEIPT",
    thankYouText: "Thank you for choosing CodeNext IT!",
    stampText: branding.companyName || "CodeNext IT",

    toLabel: meta.kind === "receipt" ? "BILL TO" : "BILL TO / CUSTOMER",
    clientName: detail.client.companyName || detail.client.name,
    clientContact:
      detail.client.name && detail.client.name !== detail.client.companyName
        ? detail.client.name
        : "",
    clientPhone: detail.client.phone || "",
    clientAddress: detail.client.address || "Pabna - 6600",

    slColumnLabel: meta.slColumnLabel,
    descColumnLabel: "ITEM DESCRIPTION / SUBJECT DETAILS",
    priceColumnLabel: `PRICE (${currencyUpper})`,
    rows,
    subtotalLabel: meta.subtotalLabel,
    showHighlightBar: meta.highlightBarMode !== "none",
    highlightBarLabel: meta.highlightBarLabel ?? "Due Payment",
    highlightBarValue: barValue,
    inWordsLabel: "In Words:",
    inWordsValue: amountToWords(
      meta.highlightBarMode === "due" ? barValue || rowsTotal : rowsTotal,
      detail.currency
    ),
    paidDateValue:
      detail.status === "PAID" || latestVerified?.paidAt || detail.paidAt
        ? formatDotDate(latestVerified?.paidAt ?? detail.paidAt ?? detail.issueDate)
        : "",
    footerNote: "This invoice generated from software, doesn't need any sign or authorization.",
    customerSignLabel: "Customer Signature",
    authorizedSignLabel: "Authorized Signature",

    receiptNumber: `RCP-${detail.invoiceNumber}`,
    receiptStatus: detail.status,
    detailsHeading: "DETAILS",
    receiptInvoiceLabel: "Invoice #",
    receiptPaymentDateLabel: "Payment date",
    receiptPaymentDateValue: formatReadableLongDate(
      latestVerified?.paidAt ?? detail.paidAt ?? detail.issueDate
    ),
    receiptMethodLabel: "Method",
    receiptMethodValue: latestVerified
      ? latestVerified.method.replace(/_/g, " ")
      : "Verified Payment",
    receiptRefLabel: "Reference",
    receiptRefValue: latestVerified?.trxId ?? "—",
    amountReceivedLabel: "AMOUNT RECEIVED",
    amountReceivedValue: formatReceiptCurrency(
      detail.paidAmount > 0 ? detail.paidAmount : detail.totalAmount,
      detail.currency
    ),
    amountReceivedFor: `for ${detail.title}`,
    receiptTotalLabel: "Invoice total",
    receiptTotalValue: formatReceiptCurrency(detail.totalAmount, detail.currency),
    receiptPaidLabel: "Total paid to date",
    receiptPaidValue: formatReceiptCurrency(detail.paidAmount, detail.currency),
    receiptBalanceLabel: "Outstanding balance",
    receiptBalanceValue: formatReceiptCurrency(detail.dueAmount, detail.currency),
    ackHeading: "ACKNOWLEDGEMENT",
    ackBody: `We acknowledge receipt of the amount stated above against invoice ${detail.invoiceNumber}. This serves as your official receipt.`,
    pageFooter: "Page 1 / 1",
  };
}
