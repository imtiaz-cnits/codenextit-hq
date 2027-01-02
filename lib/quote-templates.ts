import type { SerializedInvoiceDetail } from "@/app/actions/invoices";
import {
  amountToWords,
  type InvoiceStudioDraft,
  type StudioLineRow,
  type WorkspaceBrandingInfo,
} from "./invoice-templates";

export type QuotationTemplateId =
  | "school_sms_proposal"
  | "school_website_bundle"
  | "school_maintenance_sms"
  | "school_rfid_attendance"
  | "ecommerce_growth_proposal";

export interface QuotationTemplateMeta {
  id: QuotationTemplateId;
  label: string;
  shortLabel: string;
  description: string;
  referencePdf: string;
  defaultColor: string;
  layoutKind: "school_proposal" | "phased_investment";
}

export const QUOTATION_TEMPLATES: readonly QuotationTemplateMeta[] = [
  {
    id: "school_sms_proposal",
    label: "School Management System",
    shortLabel: "School SMS",
    description: "11-feature School SMS + setup & monthly maintenance (Polash Cadet style)",
    referencePdf: "Polash Cadet School Proposal.pdf",
    defaultColor: "#DC2626",
    layoutKind: "school_proposal",
  },
  {
    id: "school_website_bundle",
    label: "Software + Dynamic Website",
    shortLabel: "SMS + Website",
    description: "10-feature SMS + website, maintenance & non-masking SMS (Model Collectorate style)",
    referencePdf: "Software + Website - Model Collectorate School.pdf",
    defaultColor: "#DC2626",
    layoutKind: "school_proposal",
  },
  {
    id: "school_maintenance_sms",
    label: "School Maintenance & Masking SMS",
    shortLabel: "Maintenance & SMS",
    description: "17-feature full SMS + monthly maintenance & masking SMS rate (MACS style)",
    referencePdf: "MACS School MGM Proposal.pdf",
    defaultColor: "#DC2626",
    layoutKind: "school_proposal",
  },
  {
    id: "school_rfid_attendance",
    label: "RFID & Attendance Hardware",
    shortLabel: "RFID & Hardware",
    description: "9-feature SMS + ZKTeco machine, RFID cards, SMS & setup (Kulonia style)",
    referencePdf: "MACS School MGM Proposal-1.pdf",
    defaultColor: "#DC2626",
    layoutKind: "school_proposal",
  },
  {
    id: "ecommerce_growth_proposal",
    label: "E-Commerce & Growth (Phased)",
    shortLabel: "E-Comm Phased",
    description: "SEO bullets + Phase 1/2/3 Investment Breakdown tables (Ecomm 4 style)",
    referencePdf: "Ecomm 4.pdf",
    defaultColor: "#DC2626",
    layoutKind: "phased_investment",
  },
] as const;

export const QUOTATION_TEMPLATE_MAP: Record<QuotationTemplateId, QuotationTemplateMeta> = {
  school_sms_proposal: QUOTATION_TEMPLATES[0],
  school_website_bundle: QUOTATION_TEMPLATES[1],
  school_maintenance_sms: QUOTATION_TEMPLATES[2],
  school_rfid_attendance: QUOTATION_TEMPLATES[3],
  ecommerce_growth_proposal: QUOTATION_TEMPLATES[4],
};

export function isValidQuotationTemplateId(
  value: string | null | undefined
): value is QuotationTemplateId {
  return Boolean(value && value in QUOTATION_TEMPLATE_MAP);
}

export interface ProposalFeatureItem {
  id: string;
  text: string;
}

export interface ProposalPricingRow {
  id: string;
  title: string;
  subtitle: string;
  amountText: string;
  billingNote: string;
}

export interface ProposalHighlightBullet {
  id: string;
  label: string;
  text: string;
}

export interface ProposalPhaseRow {
  id: string;
  category: string;
  description: string;
  cost: string;
}

export interface ProposalPhaseSection {
  id: string;
  title: string;
  showTotalRow: boolean;
  totalLabel: string;
  totalValue: string;
  rows: ProposalPhaseRow[];
}

export interface QuotationProposalDraft {
  templateId: QuotationTemplateId;
  website: string;
  bismillahText: string;
  showBismillah: boolean;
  recipientPrefix: string;
  recipientName: string;
  dateValue: string;
  introParagraph: string;
  showIntro: boolean;

  // School Proposal layout
  featuresHeading: string;
  features: ProposalFeatureItem[];
  pricingsHeading: string;
  pricingRows: ProposalPricingRow[];
  closingNote: string;
  regardsLabel: string;
  signOffName: string;
  signOffRole: string;
  signOffCompany: string;
  brochureLabel: string;
  brochureUrl: string;

  // Phased Investment layout (Ecomm 4 style)
  highlightsHeading: string;
  highlightBullets: ProposalHighlightBullet[];
  investmentHeading: string;
  phases: ProposalPhaseSection[];

  // Footer contact
  email: string;
  phone: string;
  address: string;
}

function makeId(prefix: string, idx: number): string {
  return `${prefix}-${idx}`;
}

function formatLongProposalDate(dateIso?: string | null): string {
  const d = dateIso ? new Date(dateIso) : new Date();
  if (Number.isNaN(d.getTime())) {
    return new Date().toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "long",
      year: "numeric",
    });
  }
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

const DEFAULT_INTRO =
  "CodeNext IT provides smart, time-saving features and modules in its School Management System, designed to simplify the operation of educational institutions while saving time and reducing costs. With a deep understanding of your needs, we've carefully curated a selection of advanced modules and set an affordable budget to help you get started with ease.";

const DEFAULT_CLOSING =
  "We are glad to send you the best rates for your institution. Pricing can be negotiated by discussion if needed.";

const DEFAULT_HIGHLIGHTS: ProposalHighlightBullet[] = [
  {
    id: "hl-1",
    label: "High-Quality Backlink Acquisition:",
    text: "Securing editorial links from fashion blogs, industry magazines, and authoritative local directories to signal trust to Google.",
  },
  {
    id: "hl-2",
    label: "Local SEO (If Applicable):",
    text: 'Optimizing Google Business Profiles (GBP) for any physical retail locations to capture localized "shoe store near me" searches.',
  },
  {
    id: "hl-3",
    label: "Continuous Tracking:",
    text: "Utilizing Google Search Console and Ahrefs/SEMrush to monitor keyword position movements, indexing health, and providing you with a monthly performance report.",
  },
];

const DEFAULT_PHASES: ProposalPhaseSection[] = [
  {
    id: "phase-1",
    title: "A. Phase 1: One-Time Development & Setup",
    showTotalRow: true,
    totalLabel: "Total Setup Cost",
    totalValue: "1,40,500 BDT",
    rows: [
      {
        id: "p1-r1",
        category: "Custom UI/UX Design",
        description: "Wireframing, prototyping, and premium brand design (Figma)",
        cost: "20,000",
      },
      {
        id: "p1-r2",
        category: "Frontend & Backend Development",
        description: "Next.js architecture, API development, and custom backend panel",
        cost: "80,000",
      },
      {
        id: "p1-r3",
        category: "AI System Integration",
        description: "Smart search, recommendation engine, and chatbot deployment",
        cost: "15,000",
      },
      {
        id: "p1-r4",
        category: "Payment Gateways",
        description: "Secure local payment routing (SSLCommerz/AamarPay)",
        cost: "25,500",
      },
    ],
  },
  {
    id: "phase-2",
    title: "B. Phase 2: Annual Infrastructure Costs",
    showTotalRow: false,
    totalLabel: "Total Annual Cost",
    totalValue: "19,500 BDT",
    rows: [
      {
        id: "p2-r1",
        category: "Domain Registration",
        description: "Annual Purchase and renewal for primary domain (.com or .com.bd)",
        cost: "1,500/ year",
      },
      {
        id: "p2-r2",
        category: "Premium Cloud Hosting",
        description: "Vercel + Managed Cloud Server (DigitalOcean/AWS) allocation",
        cost: "18,000/ year",
      },
    ],
  },
  {
    id: "phase-3",
    title: "C. Phase 3: Monthly Growth & Maintenance",
    showTotalRow: false,
    totalLabel: "Total Monthly Cost",
    totalValue: "50,000 BDT",
    rows: [
      {
        id: "p3-r1",
        category: "Advanced SEO Campaign",
        description: "Continuous on-page/off-page optimization, backlinking, and reporting (Minimum 6 Months)",
        cost: "35,000/ month",
      },
      {
        id: "p3-r2",
        category: "Maintenance & SLA Support",
        description: "24/7 uptime monitoring, security patches, and routine bug fixes",
        cost: "15,000/ month",
      },
    ],
  },
];

function getTemplatePresets(templateId: QuotationTemplateId) {
  switch (templateId) {
    case "school_website_bundle":
      return {
        recipientName: "Pabna Collectorate Model School and College, Pabna",
        showIntro: true,
        features: [
          "Student Information",
          "ID Card & Certificate",
          "Attendance",
          "Staff Information",
          "Class Routine",
          "Exam Routine",
          "Result Management",
          "Admit Card & Seat Plan",
          "SMS Management",
          "User & Role Management",
        ],
        pricingRows: [
          {
            title: "Software Installation or Setup Charges",
            subtitle:
              '(Modules mentioned in "Features of school management system" will be implemented. Payable with at least 2 installments & have to pay 40% charge before start work or after signing agreement)',
            amountText: "6,000/-",
            billingNote: "(One time pay with Installment)",
          },
          {
            title: "Dynamic Website Development",
            subtitle:
              "(Dynamic website with simple management systems like, Notice Upload, Logo & School Info Change, Photo Upload, Principal's Message Edit, Institution History Edit, etc.)",
            amountText: "4,000/-",
            billingNote: "(One time pay with Installment)",
          },
          {
            title: "Monthly Maintenance Charge",
            subtitle:
              "(Maintaining software issues, supports with operating software, maintaining backups and secure databases, domain-hosting charges etc.)",
            amountText: "1,000/-",
            billingNote: "(Per Month)",
          },
          {
            title: "Non-masking SMS Rate (Per SMS)",
            subtitle: "",
            amountText: "0.38 - 0.40 BDT",
            billingNote: "",
          },
        ],
        signOffName: "Imtiaz Ahmed",
        signOffRole: "Founder & CEO",
      };

    case "school_maintenance_sms":
      return {
        recipientName: "MACS School and College, Pabna",
        showIntro: true,
        features: [
          "Student Information Management",
          "Student Profile Management",
          "QR Code System",
          "ID Card & Certificate",
          "Teacher & Staff Management",
          "Class Routine",
          "Exam Management System",
          "Result Management",
          "Attendance System with Machine Integration",
          "SMS Management",
          "Fees Management",
          "Admit Card & Seat Plan",
          "Class Promotion",
          "Multi-branch Management",
          "Cloud Based System",
          "Auto Database Backup System",
          "User & Role Management",
        ],
        pricingRows: [
          {
            title: "Monthly Maintenance Charge",
            subtitle:
              "(Maintaining software issues, supports with operating software, maintaining backups and secure databases, hosting charges etc.)",
            amountText: "6,000 - 8,000/-",
            billingNote: "(Per Month)",
          },
          {
            title: "Masking SMS Rate (Per SMS)",
            subtitle: "",
            amountText: "0.90 BDT",
            billingNote: "",
          },
        ],
        signOffName: "Imtiaz Ahmed",
        signOffRole: "Founder & CEO",
      };

    case "school_rfid_attendance":
      return {
        recipientName: "Kulonia Government Primary School, Pabna",
        showIntro: false,
        features: [
          "Student Information Management",
          "Student Profile Management",
          "Attendance System with Machine Integration & RFID Card",
          "ID Card",
          "SMS Management",
          "Class Promotion",
          "Cloud Based System",
          "Auto Database Backup System",
          "User & Role Management",
        ],
        pricingRows: [
          {
            title: "Zkteco K60 Attendance Machine",
            subtitle: "(Fingerprint & ID Card Capacity: 3000, Record Capacity: 100,000)",
            amountText: "7,500 - 8,000/-",
            billingNote: "",
          },
          {
            title: "RFID Card for Students (Per Pcs)",
            subtitle: "(Card, Box and Ribbon)",
            amountText: "70 - 75/-",
            billingNote: "(Per pcs)",
          },
          {
            title: "Monthly Maintenance Fee",
            subtitle: "(Maintaining software issues, supports with operating software)",
            amountText: "1,000 - 1,500/-",
            billingNote: "(Per Month)",
          },
          {
            title: "Masking SMS Rate (Per SMS)",
            subtitle: "With School Name branding showing on SMS.",
            amountText: "0.70 BDT",
            billingNote: "(Per SMS)",
          },
          {
            title: "Non-Masking SMS Rate (Per SMS)",
            subtitle: "Without School Name branding showing on SMS.",
            amountText: "0.45 BDT",
            billingNote: "(Per SMS)",
          },
          {
            title: "Setup and Installation Charge",
            subtitle: "(Maintaining software issues, supports with operating software)",
            amountText: "6,000 - 8,000/-",
            billingNote: "",
          },
        ],
        signOffName: "Md Ismail Hossain",
        signOffRole: "Founder & MD",
      };

    case "ecommerce_growth_proposal":
    case "school_sms_proposal":
    default:
      return {
        recipientName: "Polash Cadet School, Pabna",
        showIntro: true,
        features: [
          "Student Information",
          "ID Card & Certificate",
          "Staff Information",
          "Class Routine",
          "Exam Routine",
          "Result Management",
          "Attendance Management",
          "Fees Collection",
          "SMS Management",
          "Admit Card & Seat Plan",
          "Class Promotion",
          "Multi-branch Management",
          "User & Role Management",
        ],
        pricingRows: [
          {
            title: "Software Installation or Setup Charges",
            subtitle:
              "Cloud based system (Multi-branch) with school provided sub-domain and hosting.\n(Payable with at least 2 installments & have to pay 40% charge before start work or after signing agreement)",
            amountText: "25,000/-",
            billingNote: "(One time pay with Installment)",
          },
          {
            title: "Monthly Maintenance Charge",
            subtitle:
              "(Maintaining software issues, supports with operating software, maintaining backups and secure databases, domain-hosting charges etc.)",
            amountText: "4,000/-",
            billingNote: "(Per Month)",
          },
        ],
        signOffName: "Imtiaz Ahmed",
        signOffRole: "Founder & CEO",
      };
  }
}

export function buildProposalDraftFromTemplate(
  templateId: QuotationTemplateId,
  branding: WorkspaceBrandingInfo,
  detail?: SerializedInvoiceDetail | null
): QuotationProposalDraft {
  const preset = getTemplatePresets(templateId);

  const clientRecipient = detail
    ? [detail.client.companyName || detail.clientName, detail.client.address]
        .filter((s): s is string => Boolean(s && s.trim()))
        .join(", ")
    : preset.recipientName;

  const basePricingRows: ProposalPricingRow[] =
    detail && detail.items.length > 0 && templateId !== "ecommerce_growth_proposal"
      ? detail.items.map((item, i) => ({
          id: makeId("pr", i + 1),
          title: item.description || `Service Item ${i + 1}`,
          subtitle: item.quantity > 1 ? `Quantity: ${item.quantity}` : "",
          amountText: `${Number(item.lineTotal).toLocaleString("en-US")}/-`,
          billingNote: detail.currency || "BDT",
        }))
      : preset.pricingRows.map((row, i) => ({
          id: makeId("pr", i + 1),
          ...row,
        }));

  const clonedPhases: ProposalPhaseSection[] = DEFAULT_PHASES.map((phase, pIdx) => ({
    ...phase,
    rows:
      pIdx === 0 && detail && detail.items.length > 0
        ? detail.items.map((it, rIdx) => ({
            id: makeId("ph-r", rIdx + 1),
            category: it.description,
            description: `Qty: ${it.quantity} × ${Number(it.unitPrice).toLocaleString("en-US")}`,
            cost: Number(it.lineTotal).toLocaleString("en-US"),
          }))
        : phase.rows.map((r) => ({ ...r })),
    totalValue:
      pIdx === 0 && detail && detail.items.length > 0
        ? `${Number(detail.totalAmount).toLocaleString("en-US")} ${detail.currency}`
        : phase.totalValue,
  }));

  return {
    templateId,
    website: branding.website || "www.codenextit.com",
    bismillahText: "بِسْمِ اللَّهِ الرَّحْمَنِ الرَّحِيم",
    showBismillah: true,
    recipientPrefix: "The Principal of",
    recipientName: clientRecipient,
    dateValue: formatLongProposalDate(detail?.issueDate),
    introParagraph: DEFAULT_INTRO,
    showIntro: preset.showIntro,

    featuresHeading: "Features of School Management System",
    features: preset.features.map((text, idx) => ({ id: makeId("feat", idx + 1), text })),
    pricingsHeading: "Pricings & Offerings",
    pricingRows: basePricingRows,
    closingNote: DEFAULT_CLOSING,
    regardsLabel: "Regards,",
    signOffName: preset.signOffName,
    signOffRole: preset.signOffRole,
    signOffCompany: "CodeNext IT Solution",
    brochureLabel: "Get Digital Brochure",
    brochureUrl: branding.website
      ? branding.website.startsWith("http")
        ? branding.website
        : `https://${branding.website}`
      : "https://www.codenextit.com",

    highlightsHeading: "Step 5: Off-Page SEO & Authority Building (Ongoing Monthly)",
    highlightBullets: DEFAULT_HIGHLIGHTS.map((b) => ({ ...b })),
    investmentHeading: "6. Investment & Budget Breakdown",
    phases: clonedPhases,

    email: branding.email || "codenextit@gmail.com",
    phone: branding.phone || "+880 1788 428 280 , +880 1300 793 313",
    address:
      branding.address || "4th Floor, Hazi Akbar Ali Super Market, A. Hamid Rd, Pabna",
  };
}

function parseNumericAmount(raw: string): number {
  const match = raw.replace(/,/g, "").match(/\d+(\.\d+)?/);
  return match ? Number(match[0]) : 0;
}

/**
 * Applies one of the 5 CodeNext IT Proposal/Quotation content categories directly onto
 * the existing modern LetterheadInvoicePaper draft — keeping the exact same visual design.
 */
export function applyQuotationTemplateToDraft(
  prev: InvoiceStudioDraft,
  templateId: QuotationTemplateId,
  detail?: SerializedInvoiceDetail | null
): InvoiceStudioDraft {
  const preset = getTemplatePresets(templateId);

  let subjectBannerTitle = "SUBJECT / PROJECT: SCHOOL MANAGEMENT SYSTEM PROPOSAL";
  let subjectBannerTags = "";
  let rows: StudioLineRow[] = [];

  if (templateId === "ecommerce_growth_proposal") {
    subjectBannerTitle = "SUBJECT / PROJECT: E-COMMERCE DEVELOPMENT & DIGITAL GROWTH";
    subjectBannerTags =
      "[Phase 1: One-Time Setup] [Phase 2: Annual Infrastructure] [Phase 3: Monthly SEO & SLA Support]";
    let sl = 1;
    rows = DEFAULT_PHASES.flatMap((phase) =>
      phase.rows.map((r) => {
        const idx = String(sl++).padStart(2, "0");
        const phaseTag = phase.id === "phase-1" ? "PHASE 1" : phase.id === "phase-2" ? "PER YEAR" : "PER MONTH";
        return {
          id: `qt-${templateId}-${idx}`,
          slOrDate: idx,
          title: r.category,
          description: `${phase.title.replace(/^[A-Z]\.\s*/, "")} — ${r.description}`,
          note: r.cost.includes("/") ? `Rate: ${r.cost}` : "",
          serviceType: phaseTag,
          amount: parseNumericAmount(r.cost),
        };
      })
    );
  } else {
    if (templateId === "school_website_bundle") {
      subjectBannerTitle = "SUBJECT / PROJECT: SCHOOL MANAGEMENT SYSTEM & DYNAMIC WEBSITE";
    } else if (templateId === "school_maintenance_sms") {
      subjectBannerTitle = "SUBJECT / PROJECT: SCHOOL MAINTENANCE & MASKING SMS PROPOSAL";
    } else if (templateId === "school_rfid_attendance") {
      subjectBannerTitle = "SUBJECT / PROJECT: RFID ATTENDANCE MACHINE & SCHOOL MANAGEMENT";
    }

    subjectBannerTags = preset.features.map((f) => `[${f}]`).join(" ");
    rows = preset.pricingRows.map((r, i) => {
      const idx = String(i + 1).padStart(2, "0");
      const upperTitle = r.title.toLowerCase();
      const serviceType = upperTitle.includes("sms")
        ? "PER SMS"
        : upperTitle.includes("monthly")
          ? "PER MONTH"
          : upperTitle.includes("machine")
            ? "HARDWARE"
            : upperTitle.includes("rfid")
              ? "PER PCS"
              : "ONE TIME";
      return {
        id: `qt-${templateId}-${idx}`,
        slOrDate: idx,
        title: r.title,
        description: r.subtitle || r.billingNote || "Included in proposal",
        note:
          r.amountText.includes("-") || r.billingNote
            ? `Ref: ${r.amountText}${r.billingNote ? ` ${r.billingNote}` : ""}`
            : "",
        serviceType,
        amount: parseNumericAmount(r.amountText),
      };
    });
  }

  // Cap template preset defaults to 2 rows so every quotation fits cleanly on 1 A4 page
  // (users can always click "+ Add line item" for extra rows).
  const resolvedRows: StudioLineRow[] =
    detail && detail.items.length > 0
      ? detail.items.map((it, i) => ({
          id: it.id,
          slOrDate: String(i + 1).padStart(2, "0"),
          title: it.description,
          description: `Qty: ${it.quantity} × ${Number(it.unitPrice).toLocaleString("en-US")}`,
          note: "",
          serviceType: "PROPOSAL",
          amount: Number(it.lineTotal),
        }))
      : rows.slice(0, 2);

  const subtotal = resolvedRows.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
  const currency = detail?.currency || "BDT";

  return {
    ...prev,
    docHeading: "QUOTATION",
    invoiceNoLabel: "Quote No:",
    dueDateLabel: "Valid Until:",
    subjectBannerTitle,
    subjectBannerTags,
    clientName: detail ? detail.client.companyName || detail.clientName : prev.clientName || preset.recipientName,
    clientRefLine: detail
      ? `Subject Reference: ${detail.title || preset.recipientName}`
      : `Subject Reference: ${QUOTATION_TEMPLATE_MAP[templateId].label}`,
    rows: resolvedRows,
    discountTaxValue: 0,
    paidAmountValue: 0,
    showHighlightBar: false,
    inWordsValue: amountToWords(subtotal, currency),
    thankYouText:
      "Pricing can be negotiated by discussion if needed. Thank you for choosing CodeNext IT!",
  };
}
