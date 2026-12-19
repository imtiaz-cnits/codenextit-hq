import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import {
  drawFooter,
  drawHeader,
  drawNotesBlock,
  drawTotalsBox,
  formatPdfCurrency,
  hexToRgb,
  LINE,
  loadLogoDataUrl,
  MARGIN,
  MUTED,
  SLATE,
  SUCCESS,
} from "./engine";
import {
  fetchWorkspaceSettings,
  type WorkspaceSettings,
} from "@/hooks/use-workspace-settings";
import { formatDate } from "@/lib/format";
import type { SerializedSalarySheet } from "@/app/actions/payroll";

const MONTH_LABELS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function formatPayPeriod(monthKey: string): string {
  const [yStr, mStr] = monthKey.split("-");
  const mIdx = Number.parseInt(mStr || "1", 10) - 1;
  const label = MONTH_LABELS[mIdx] ?? monthKey;
  return `${label} ${yStr ?? ""}`.trim();
}

export async function generatePayslipPdf(
  sheet: SerializedSalarySheet,
  brandingOverride?: WorkspaceSettings
): Promise<jsPDF> {
  const branding = brandingOverride ?? (await fetchWorkspaceSettings());
  const logo = await loadLogoDataUrl(branding.logo_url);
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const primary = hexToRgb(branding.primary_color);
  const accent = hexToRgb(branding.accent_color);
  const pageW = doc.internal.pageSize.getWidth();
  const periodLabel = formatPayPeriod(sheet.month);

  drawHeader(doc, {
    title: "PAYSLIP",
    subtitle: periodLabel,
    status: sheet.status,
    branding,
    logoDataUrl: logo,
  });

  // Employee & Pay Period metadata block
  const metaX = pageW / 2 + 10;
  let y = 126;

  doc.setTextColor(...MUTED);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.text("EMPLOYEE", MARGIN, y);
  doc.text("PAYROLL DETAILS", metaX, y);

  y += 16;
  doc.setTextColor(...SLATE);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text(sheet.employeeName, MARGIN, y);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...MUTED);
  let ly = y + 14;
  if (sheet.employeeDesignation) {
    doc.text(sheet.employeeDesignation, MARGIN, ly);
    ly += 12;
  }
  doc.text(`Department: ${sheet.employeeDepartment}`, MARGIN, ly);
  ly += 12;
  if (sheet.employeeCode) {
    doc.text(`Employee ID: ${sheet.employeeCode}`, MARGIN, ly);
    ly += 12;
  }
  if (sheet.employeeEmail) {
    doc.text(sheet.employeeEmail, MARGIN, ly);
    ly += 12;
  }

  const metaRows: Array<[string, string]> = [
    ["Pay Period", periodLabel],
    ["Currency", sheet.currency],
    ["Payment Status", sheet.status],
    ["Paid Date", sheet.paidAt ? formatDate(sheet.paidAt) : "Pending"],
  ];
  if (sheet.allowances.paymentMethod) {
    metaRows.push([
      "Method",
      sheet.allowances.paymentMethod.replace(/_/g, " "),
    ]);
  }

  let ry = y + 14;
  for (const [label, value] of metaRows) {
    doc.setTextColor(...MUTED);
    doc.setFont("helvetica", "normal");
    doc.text(label, metaX, ry);
    doc.setTextColor(...SLATE);
    doc.setFont("helvetica", "bold");
    doc.text(value, pageW - MARGIN, ry, { align: "right" });
    ry += 14;
  }

  const tableStartY = Math.max(ly, ry) + 18;

  const earningRows: Array<[string, string, string]> = [
    ["Base Salary", "Earnings", formatPdfCurrency(sheet.baseSalary, sheet.currency)],
  ];
  if (sheet.allowances.transport > 0) {
    earningRows.push([
      "Transport Allowance",
      "Allowance",
      formatPdfCurrency(sheet.allowances.transport, sheet.currency),
    ]);
  }
  if (sheet.allowances.medical > 0) {
    earningRows.push([
      "Medical Allowance",
      "Allowance",
      formatPdfCurrency(sheet.allowances.medical, sheet.currency),
    ]);
  }
  if (sheet.allowances.mobile > 0) {
    earningRows.push([
      "Mobile / Internet Allowance",
      "Allowance",
      formatPdfCurrency(sheet.allowances.mobile, sheet.currency),
    ]);
  }
  if (sheet.allowances.bonus > 0) {
    earningRows.push([
      "Performance / Festival Bonus",
      "Bonus",
      formatPdfCurrency(sheet.allowances.bonus, sheet.currency),
    ]);
  }
  if (sheet.allowances.other > 0) {
    earningRows.push([
      "Other Allowances",
      "Allowance",
      formatPdfCurrency(sheet.allowances.other, sheet.currency),
    ]);
  }
  if (sheet.deductions > 0) {
    earningRows.push([
      "Deductions (Late / Advance / Tax)",
      "Deduction",
      `- ${formatPdfCurrency(sheet.deductions, sheet.currency)}`,
    ]);
  }

  autoTable(doc, {
    startY: tableStartY,
    head: [["Component", "Category", "Amount"]],
    body: earningRows,
    margin: { left: MARGIN, right: MARGIN },
    styles: {
      font: "helvetica",
      fontSize: 9.5,
      cellPadding: 8,
      textColor: SLATE,
      lineColor: LINE,
      lineWidth: 0.5,
    },
    headStyles: {
      fillColor: primary,
      textColor: [255, 255, 255],
      fontStyle: "bold",
      halign: "left",
    },
    columnStyles: {
      0: { cellWidth: "auto" },
      1: { cellWidth: 110 },
      2: { cellWidth: 120, halign: "right" },
    },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  type WithLast = jsPDF & { lastAutoTable?: { finalY: number } };
  const afterTable = (doc as WithLast).lastAutoTable?.finalY ?? tableStartY + 60;

  const totalsEnd = drawTotalsBox(
    doc,
    afterTable + 18,
    [
      {
        label: "Gross Earnings",
        value: formatPdfCurrency(sheet.grossSalary, sheet.currency),
      },
      {
        label: "Total Deductions",
        value: `- ${formatPdfCurrency(sheet.deductions, sheet.currency)}`,
      },
    ],
    "NET PAYABLE",
    formatPdfCurrency(sheet.netPayable, sheet.currency),
    sheet.status === "PAID" ? SUCCESS : accent
  );

  if (sheet.allowances.notes) {
    drawNotesBlock(doc, "PAYROLL NOTES", sheet.allowances.notes, totalsEnd + 20);
  }

  drawFooter(doc, branding);
  return doc;
}

export async function downloadPayslipPdf(sheet: SerializedSalarySheet): Promise<void> {
  const doc = await generatePayslipPdf(sheet);
  const safeName = sheet.employeeName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  doc.save(`payslip_${safeName || "staff"}_${sheet.month}.pdf`);
}
