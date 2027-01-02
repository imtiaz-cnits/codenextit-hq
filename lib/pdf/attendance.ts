import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import {
  drawFooter,
  drawHeader,
  hexToRgb,
  LINE,
  loadLogoDataUrl,
  MARGIN,
  SLATE,
} from "./engine";
import { fetchWorkspaceSettings } from "@/hooks/use-workspace-settings";
import { formatDate, formatTime } from "@/lib/format";
import type { SerializedAttendanceLog } from "@/app/actions/attendance";

function formatMinutes(minutes: number | null): string {
  if (minutes === null) return "In Progress";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h}h ${m}m`;
}

export async function downloadAttendanceReportPdf(params: {
  logs: SerializedAttendanceLog[];
  rangeStart: string;
  rangeEnd: string;
}): Promise<void> {
  const branding = await fetchWorkspaceSettings();
  const logo = await loadLogoDataUrl(branding.logo_url);
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const primary = hexToRgb(branding.primary_color);

  drawHeader(doc, {
    title: "ATTENDANCE",
    subtitle: `${params.rangeStart} to ${params.rangeEnd}`,
    status: `${params.logs.length} RECORDS`,
    branding,
    logoDataUrl: logo,
  });

  const rows = params.logs.map((log) => [
    formatDate(log.date),
    log.employeeName,
    log.department,
    log.clockIn ? formatTime(log.clockIn) : "-",
    log.clockOut ? formatTime(log.clockOut) : "-",
    formatMinutes(log.durationMinutes),
    log.isLate
      ? `Late (${log.lateByMinutes}m)`
      : log.hasLatePermission
        ? "Excused"
        : "On Time",
  ]);

  autoTable(doc, {
    startY: 112,
    head: [["Date", "Employee", "Dept", "Clock In", "Clock Out", "Duration", "Status"]],
    body: rows.length > 0 ? rows : [["-", "No attendance records in selected range", "-", "-", "-", "-", "-"]],
    margin: { left: MARGIN, right: MARGIN },
    styles: {
      font: "helvetica",
      fontSize: 8.5,
      cellPadding: 6,
      textColor: SLATE,
      lineColor: LINE,
      lineWidth: 0.5,
    },
    headStyles: {
      fillColor: primary,
      textColor: [255, 255, 255],
      fontStyle: "bold",
    },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  drawFooter(doc, branding);
  doc.save(`attendance_report_${params.rangeStart}_to_${params.rangeEnd}.pdf`);
}
