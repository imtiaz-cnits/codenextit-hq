"use client";

import Link from "next/link";
import {
  Activity,
  CalendarPlus,
  Code2,
  RefreshCw,
  RotateCw,
  Settings2,
} from "lucide-react";
import type { SerializedSoftwareInstance } from "@/app/actions/licenses";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatCurrency, formatDate, formatDateTime } from "@/lib/format";
import { DataPagination, usePagination } from "@/components/ui/pagination-controls";
import { cn } from "@/lib/utils";

function statusBadgeStyle(status: string): string {
  switch (status) {
    case "ACTIVE":
      return "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30";
    case "WARNING":
      return "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30";
    case "GRACE":
      return "bg-orange-500/15 text-orange-600 dark:text-orange-400 border-orange-500/30";
    case "SUSPENDED":
      return "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30";
    default:
      return "bg-muted text-muted-foreground border-border";
  }
}

interface LicensesListProps {
  instances: SerializedSoftwareInstance[];
  viewMode?: "card" | "list";
  syncingId: string | null;
  onExtendGrace: (inst: SerializedSoftwareInstance) => void;
  onSync: (inst: SerializedSoftwareInstance) => void;
  onShowGuide: (inst: SerializedSoftwareInstance) => void;
  onConfigure: (inst: SerializedSoftwareInstance) => void;
  onRotate: (inst: SerializedSoftwareInstance) => void;
}

export function LicensesList({
  instances,
  viewMode = "list",
  syncingId,
  onExtendGrace,
  onSync,
  onShowGuide,
  onConfigure,
  onRotate,
}: LicensesListProps) {
  const pager = usePagination(instances, 20);
  return (
    <div className="space-y-3">
      {/* Mobile Stacked Cards / Desktop Card Grid */}
      <div
        className={
          viewMode === "card"
            ? "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5"
            : "grid grid-cols-1 gap-3 md:hidden"
        }
      >
        {pager.pageItems.map((inst) => (
          <Card
            key={inst.id}
            className="group overflow-hidden transition-all duration-300 hover:shadow-lg hover:-translate-y-0.5 bg-card/75 border border-primary/12"
          >
            <CardContent className="p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-sm truncate">{inst.appName}</p>
                  <p className="text-xs text-muted-foreground font-mono truncate">
                    {inst.appDomain}
                  </p>
                </div>
                <Badge
                  variant="outline"
                  className={cn("text-[10px] shrink-0", statusBadgeStyle(inst.status))}
                >
                  {inst.status}
                </Badge>
              </div>

              <div className="text-xs text-muted-foreground">
                {inst.clientName} ·{" "}
                <Link
                  href={`/billing/services?serviceId=${inst.serviceId}`}
                  className="text-primary hover:underline font-medium"
                >
                  {inst.serviceName}
                </Link>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-border/50 text-xs">
                <div>
                  <p className="text-[10px] text-muted-foreground">Key Prefix</p>
                  <p className="font-mono font-medium">{inst.licenseKeyPrefix}...</p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] text-muted-foreground">Due Balance</p>
                  <Link
                    href={`/finance/invoices?serviceId=${inst.serviceId}`}
                    className={cn(
                      "font-mono font-semibold hover:underline",
                      inst.dueAmount > 0 ? "text-rose-600 dark:text-rose-400" : ""
                    )}
                    title="View linked invoices for this service"
                  >
                    {formatCurrency(inst.dueAmount, inst.currency)}
                  </Link>
                </div>
              </div>

              {inst.manualOverrideUntil && (
                <Badge
                  variant="outline"
                  className="text-[10px] bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/30"
                >
                  Override until {formatDate(inst.manualOverrideUntil)}
                </Badge>
              )}

              <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 px-2 text-xs cursor-pointer"
                  onClick={() => onExtendGrace(inst)}
                >
                  <CalendarPlus className="h-3.5 w-3.5 mr-1" /> Grace
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 px-2 text-xs cursor-pointer"
                  disabled={syncingId === inst.id}
                  onClick={() => onSync(inst)}
                >
                  <RefreshCw
                    className={cn("h-3.5 w-3.5 mr-1", syncingId === inst.id && "animate-spin")}
                  />
                  Sync &amp; Test Webhook
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs cursor-pointer"
                  onClick={() => onShowGuide(inst)}
                >
                  <Code2 className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs cursor-pointer"
                  onClick={() => onConfigure(inst)}
                >
                  <Settings2 className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs text-amber-600 cursor-pointer"
                  onClick={() => onRotate(inst)}
                >
                  <RotateCw className="h-3.5 w-3.5" />
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Desktop Table */}
      <Card
        className={
          viewMode === "list"
            ? "hidden md:block bg-card/75 border-primary/12 shadow-sm overflow-hidden"
            : "hidden"
        }
      >
        <CardHeader className="py-3.5 px-5 border-b border-border/40 bg-muted/10">
          <CardTitle className="text-base">Software Licenses ({instances.length})</CardTitle>
        </CardHeader>
        <Table>
          <TableHeader className="bg-muted/30">
            <TableRow className="hover:bg-muted/30">
              <TableHead className="text-[10px] font-semibold uppercase tracking-wider">
                Application &amp; Domain
              </TableHead>
              <TableHead className="text-[10px] font-semibold uppercase tracking-wider">
                Client / Service
              </TableHead>
              <TableHead className="text-[10px] font-semibold uppercase tracking-wider">
                Key Prefix
              </TableHead>
              <TableHead className="text-[10px] font-semibold uppercase tracking-wider">
                Status
              </TableHead>
              <TableHead className="text-right text-[10px] font-semibold uppercase tracking-wider">
                Due
              </TableHead>
              <TableHead className="text-[10px] font-semibold uppercase tracking-wider">
                Last Ping
              </TableHead>
              <TableHead className="text-right text-[10px] font-semibold uppercase tracking-wider">
                Actions
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pager.pageItems.map((inst) => (
              <TableRow key={inst.id} className="hover:bg-muted/20 transition-colors">
                <TableCell>
                  <div className="font-medium text-sm">{inst.appName}</div>
                  <div className="text-xs font-mono text-muted-foreground">{inst.appDomain}</div>
                </TableCell>
                <TableCell>
                  <div className="text-xs font-medium">{inst.clientName}</div>
                  <Link
                    href={`/billing/services?serviceId=${inst.serviceId}`}
                    className="block text-[11px] text-primary hover:underline truncate max-w-[180px]"
                    title="View billing service details"
                  >
                    {inst.serviceName}
                  </Link>
                </TableCell>
                <TableCell className="font-mono text-xs">{inst.licenseKeyPrefix}...</TableCell>
                <TableCell>
                  <div className="flex flex-col items-start gap-1">
                    <Badge
                      variant="outline"
                      className={cn("text-[10px]", statusBadgeStyle(inst.status))}
                    >
                      {inst.status}
                    </Badge>
                    {inst.manualOverrideUntil && (
                      <Badge
                        variant="outline"
                        className="text-[10px] bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/30"
                      >
                        Override → {formatDate(inst.manualOverrideUntil)}
                      </Badge>
                    )}
                  </div>
                </TableCell>
                <TableCell
                  className={cn(
                    "text-right font-mono text-xs font-semibold whitespace-nowrap",
                    inst.dueAmount > 0 ? "text-rose-600 dark:text-rose-400" : ""
                  )}
                >
                  <Link
                    href={`/finance/invoices?serviceId=${inst.serviceId}`}
                    className="hover:underline"
                    title="View invoices driving this license status"
                  >
                    {formatCurrency(inst.dueAmount, inst.currency)}
                  </Link>
                </TableCell>
                <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                  {inst.lastPingAt ? (
                    <div className="flex items-center gap-1.5">
                      <Activity className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                      <div>
                        <div>{formatDateTime(inst.lastPingAt)}</div>
                        {inst.appVersion && (
                          <div className="text-[10px] font-mono">v{inst.appVersion}</div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <span>Never pinged</span>
                  )}
                </TableCell>
                <TableCell className="text-right">
                  <div className="inline-flex items-center gap-1">
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 px-2 text-xs cursor-pointer"
                      onClick={() => onExtendGrace(inst)}
                    >
                      <CalendarPlus className="h-3.5 w-3.5 mr-1" /> Grace
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 cursor-pointer"
                      disabled={syncingId === inst.id}
                      onClick={() => onSync(inst)}
                      aria-label="Sync and test unlock webhook"
                      title="Sync & Test Unlock Webhook"
                    >
                      <RefreshCw
                        className={cn("h-4 w-4", syncingId === inst.id && "animate-spin")}
                      />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 cursor-pointer"
                      onClick={() => onShowGuide(inst)}
                      aria-label="Integration guide"
                      title="Integration Guide"
                    >
                      <Code2 className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 cursor-pointer"
                      onClick={() => onConfigure(inst)}
                      aria-label="Configure license settings"
                      title="Configure Settings"
                    >
                      <Settings2 className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-amber-600 hover:text-amber-600 cursor-pointer"
                      onClick={() => onRotate(inst)}
                      aria-label="Rotate license key"
                      title="Rotate Key"
                    >
                      <RotateCw className="h-4 w-4" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
      <DataPagination
        page={pager.page}
        totalPages={pager.totalPages}
        totalItems={pager.totalItems}
        startIndex={pager.startIndex}
        endIndex={pager.endIndex}
        onPageChange={pager.setPage}
      />
    </div>
  );
}
