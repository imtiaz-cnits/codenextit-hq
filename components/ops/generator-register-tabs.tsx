"use client";

import * as React from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Edit,
  Eye,
  Plus,
  Trash2,
} from "lucide-react";
import type {
  GeneratorDto,
  GeneratorMaintenanceLogDto,
  GeneratorRefuelingLogDto,
} from "@/app/actions/generator";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatCurrency, formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { GeneratorViewItem } from "./generator-dialogs";
import type { GeneratorStatsSummary } from "./generator-overview-tab";

export interface OilChangeStats {
  lastDate: string | null;
  nextDate: string | null;
  runtimeSince: number;
  remainingHours: number;
  status: "none" | "good" | "warning" | "critical";
}

function isMobilItem(itemType: string): boolean {
  const lower = (itemType || "").toLowerCase();
  return lower.includes("mobil") || lower.includes("oil");
}

function renderStatusBadge(status: GeneratorDto["status"]) {
  switch (status) {
    case "ACTIVE":
      return (
        <Badge className="bg-green-500/10 text-green-500 border-none capitalize">
          Active
        </Badge>
      );
    case "MAINTENANCE":
      return (
        <Badge className="bg-yellow-500/10 text-yellow-500 border-none capitalize">
          Service
        </Badge>
      );
    case "STANDBY":
      return (
        <Badge className="bg-blue-500/10 text-blue-500 border-none capitalize">
          Standby
        </Badge>
      );
    case "BROKEN":
      return (
        <Badge className="bg-red-500/10 text-red-500 border-none capitalize">
          Broken
        </Badge>
      );
  }
}

// ---------------------------------------------------------------------------
// Refueling Tab Content
// ---------------------------------------------------------------------------

interface RefuelingTabProps {
  allRefuelingLogs: GeneratorRefuelingLogDto[];
  filteredRefuels: GeneratorRefuelingLogDto[];
  stats: GeneratorStatsSummary;
  pageSize: number;
  genName: (id: string) => string;
  onViewItem: (item: GeneratorViewItem) => void;
  onDeleteRefueling: (log: GeneratorRefuelingLogDto) => void;
}

export function GeneratorRefuelingTab({
  allRefuelingLogs,
  filteredRefuels,
  stats,
  pageSize,
  genName,
  onViewItem,
  onDeleteRefueling,
}: RefuelingTabProps) {
  const [page, setPage] = React.useState(1);
  const totalPages = Math.max(1, Math.ceil(filteredRefuels.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paged = filteredRefuels.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <Card className="bg-card/45 border-border/50 shadow-sm overflow-hidden">
      <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-border/40 pb-4 gap-4">
        <div>
          <CardTitle className="text-base font-semibold">
            Fuel Accounts (Petrol / Mobil)
          </CardTitle>
          <CardDescription>
            Log gasoline purchases and mobil/engine oil lubricant expenses.
          </CardDescription>
        </div>
        {allRefuelingLogs.length > 0 && (
          <div className="flex items-center gap-6 self-start sm:self-center shrink-0">
            <div className="flex flex-col items-end">
              <span className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider">
                Last Refueling
              </span>
              <span className="text-base font-bold text-foreground mt-0.5">
                {formatCurrency(allRefuelingLogs[0].cost, allRefuelingLogs[0].currency)}{" "}
                <span className="font-normal text-muted-foreground text-[11px]">
                  ({allRefuelingLogs[0].litersAdded}L)
                </span>
              </span>
            </div>
            <div className="h-8 w-px bg-border hidden sm:block" />
            <div className="flex flex-col items-end">
              <span className="text-[10px] text-primary uppercase font-bold tracking-wider">
                Total Refueling
              </span>
              <span className="text-base font-bold text-primary mt-0.5">
                {formatCurrency(stats.totalCostBDT, "BDT")}
                {stats.totalCostUSD > 0 &&
                  ` + ${formatCurrency(stats.totalCostUSD, "USD")}`}
                <span className="font-normal text-muted-foreground text-[11px] ml-1">
                  (
                  {(stats.totalPetrolLiters + stats.totalMobilLiters)
                    .toFixed(2)
                    .replace(/\.00$/, "")}
                  L)
                </span>
              </span>
            </div>
          </div>
        )}
      </CardHeader>

      <CardContent className="p-3 md:p-6 md:pt-1">
        <div className="hidden md:block overflow-x-auto scrollbar-hide -mx-6">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50 hover:bg-muted/50">
                <TableHead className="font-bold text-foreground/90 text-xs uppercase tracking-wider pl-6">
                  Date Refueled
                </TableHead>
                <TableHead className="font-bold text-foreground/90 text-xs uppercase tracking-wider">
                  Item Account Description
                </TableHead>
                <TableHead className="font-bold text-foreground/90 text-xs uppercase tracking-wider">
                  Quantity
                </TableHead>
                <TableHead className="font-bold text-foreground/90 text-xs uppercase tracking-wider">
                  Total Cost
                </TableHead>
                <TableHead className="font-bold text-foreground/90 text-xs uppercase tracking-wider">
                  Rate / Liter
                </TableHead>
                <TableHead className="font-bold text-foreground/90 text-xs uppercase tracking-wider">
                  Supplier/Vendor
                </TableHead>
                <TableHead className="font-bold text-foreground/90 text-xs uppercase tracking-wider">
                  Generator
                </TableHead>
                <TableHead className="font-bold text-foreground/90 text-xs uppercase tracking-wider text-right pr-6">
                  Actions
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paged.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={8}
                    className="text-center text-muted-foreground py-10"
                  >
                    No refueling found for selected range.
                  </TableCell>
                </TableRow>
              ) : (
                paged.map((log) => {
                  const rate = log.litersAdded > 0 ? log.cost / log.litersAdded : 0;
                  const mobil = isMobilItem(log.itemType);
                  return (
                    <TableRow key={log.id}>
                      <TableCell className="text-sm pl-6">
                        {formatDate(log.refueledAt)}
                      </TableCell>
                      <TableCell className="font-semibold text-sm">
                        <span
                          className={
                            mobil
                              ? "text-purple-600 dark:text-purple-400"
                              : "text-amber-600 dark:text-amber-400"
                          }
                        >
                          {mobil ? "Mobil purchase" : "Petrol purchase"}
                        </span>
                      </TableCell>
                      <TableCell className="font-mono text-sm font-medium">
                        {log.litersAdded} Liters
                      </TableCell>
                      <TableCell className="font-mono text-sm font-semibold">
                        {formatCurrency(log.cost, log.currency)}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {formatCurrency(rate, log.currency)}/L
                      </TableCell>
                      <TableCell className="text-sm">{log.vendor || "—"}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {genName(log.generatorId)}
                      </TableCell>
                      <TableCell className="text-right pr-6">
                        <div className="flex justify-end gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-primary cursor-pointer"
                            onClick={() => onViewItem({ type: "refuel", data: log })}
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-destructive cursor-pointer"
                            onClick={() => onDeleteRefueling(log)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>

        <div className="md:hidden space-y-3">
          {paged.length === 0 ? (
            <div className="h-32 flex items-center justify-center text-muted-foreground italic text-sm bg-muted/5 rounded-xl border border-dashed">
              No refueling found for selected range.
            </div>
          ) : (
            paged.map((log) => {
              const mobil = isMobilItem(log.itemType);
              return (
                <div
                  key={log.id}
                  className="bg-muted/10 rounded-xl p-4 border border-muted-foreground/10 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-[10px] uppercase font-bold text-muted-foreground">
                        Date Refueled
                      </p>
                      <p className="font-semibold text-sm">
                        {formatDate(log.refueledAt)}
                      </p>
                    </div>
                    <Badge
                      className={cn(
                        "px-2 py-0.5 text-[10px] font-bold border-none",
                        mobil
                          ? "bg-purple-500/10 text-purple-600 dark:text-purple-400"
                          : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                      )}
                    >
                      {mobil ? "Mobil purchase" : "Petrol purchase"}
                    </Badge>
                  </div>
                  <div className="grid grid-cols-2 gap-4 py-2 border-y border-dashed">
                    <div>
                      <p className="text-[10px] uppercase font-bold text-muted-foreground mb-0.5">
                        Quantity
                      </p>
                      <p className="font-mono text-xs font-bold">{log.litersAdded} L</p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase font-bold text-muted-foreground mb-0.5">
                        Total Cost
                      </p>
                      <p className="font-mono text-xs font-bold">
                        {formatCurrency(log.cost, log.currency)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <div className="min-w-0">
                      <p className="text-[10px] uppercase font-bold text-muted-foreground mb-0.5">
                        Vendor
                      </p>
                      <p className="text-xs font-semibold truncate">
                        {log.vendor || "—"}
                      </p>
                    </div>
                    <div className="flex gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-primary cursor-pointer"
                        onClick={() => onViewItem({ type: "refuel", data: log })}
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive cursor-pointer"
                        onClick={() => onDeleteRefueling(log)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {totalPages > 1 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t mt-4">
            <p className="text-xs text-muted-foreground">
              Showing <strong>{(safePage - 1) * pageSize + 1}</strong>–
              <strong>
                {Math.min(safePage * pageSize, filteredRefuels.length)}
              </strong>{" "}
              of <strong>{filteredRefuels.length}</strong> records
            </p>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 px-2 cursor-pointer"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-4 w-4" /> Prev
              </Button>
              {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => i + 1).map(
                (p) => (
                  <Button
                    key={p}
                    type="button"
                    variant={p === safePage ? "default" : "outline"}
                    size="sm"
                    className="h-8 w-8 p-0 cursor-pointer"
                    onClick={() => setPage(p)}
                  >
                    {p}
                  </Button>
                )
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 px-2 cursor-pointer"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Service & Maintenance Tab Content
// ---------------------------------------------------------------------------

interface ServiceTabProps {
  filteredMaint: GeneratorMaintenanceLogDto[];
  oilChangeStats: OilChangeStats;
  pageSize: number;
  genName: (id: string) => string;
  onViewItem: (item: GeneratorViewItem) => void;
  onDeleteMaintenance: (log: GeneratorMaintenanceLogDto) => void;
}

export function GeneratorServiceTab({
  filteredMaint,
  oilChangeStats,
  pageSize,
  genName,
  onViewItem,
  onDeleteMaintenance,
}: ServiceTabProps) {
  const [page, setPage] = React.useState(1);
  const totalPages = Math.max(1, Math.ceil(filteredMaint.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paged = filteredMaint.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <Card className="bg-card/45 border-border/50 shadow-sm overflow-hidden">
      <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-border/40 pb-4 gap-4">
        <div>
          <CardTitle className="text-base font-semibold">
            Service & Maintenance Register
          </CardTitle>
          <CardDescription>
            Track oil changes, filter cleanings, and mechanical inspections.
          </CardDescription>
        </div>
        {oilChangeStats.lastDate ? (
          <div className="flex items-center gap-6 self-start sm:self-center shrink-0">
            <div className="flex flex-col items-end">
              <span className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider">
                Last Oil Change
              </span>
              <span className="text-sm font-bold text-foreground mt-0.5">
                {formatDate(oilChangeStats.lastDate)}{" "}
                <span className="font-normal text-muted-foreground text-[11px]">
                  ({oilChangeStats.runtimeSince.toFixed(1)} hrs ago)
                </span>
              </span>
            </div>
            <div className="h-8 w-px bg-border hidden sm:block" />
            <div className="flex flex-col items-end">
              <span className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider">
                Next Oil Change
              </span>
              <span
                className={cn(
                  "text-sm font-bold mt-0.5 flex items-center gap-1.5",
                  oilChangeStats.status === "critical"
                    ? "text-rose-500 animate-pulse font-extrabold"
                    : oilChangeStats.status === "warning"
                      ? "text-amber-500"
                      : "text-emerald-500"
                )}
              >
                {oilChangeStats.remainingHours.toFixed(1)} hrs left
                {oilChangeStats.nextDate && (
                  <span className="font-normal text-muted-foreground text-[11px]">
                    (or {formatDate(oilChangeStats.nextDate)})
                  </span>
                )}
              </span>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-6 self-start sm:self-center shrink-0">
            <div className="flex flex-col items-end">
              <span className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider">
                Last Oil Change
              </span>
              <span className="text-sm font-semibold text-muted-foreground mt-0.5">
                No records
              </span>
            </div>
            <div className="h-8 w-px bg-border hidden sm:block" />
            <div className="flex flex-col items-end">
              <span className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider">
                Next Oil Change
              </span>
              <span className="text-sm font-semibold text-muted-foreground mt-0.5">
                No records
              </span>
            </div>
          </div>
        )}
      </CardHeader>

      <CardContent className="p-3 md:p-6 md:pt-1">
        <div className="hidden md:block overflow-x-auto scrollbar-hide -mx-6">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50 hover:bg-muted/50">
                <TableHead className="font-bold text-foreground/90 text-xs uppercase tracking-wider pl-6">
                  Service Date
                </TableHead>
                <TableHead className="font-bold text-foreground/90 text-xs uppercase tracking-wider">
                  Service Type
                </TableHead>
                <TableHead className="font-bold text-foreground/90 text-xs uppercase tracking-wider">
                  Service Cost
                </TableHead>
                <TableHead className="font-bold text-foreground/90 text-xs uppercase tracking-wider">
                  Performed By
                </TableHead>
                <TableHead className="font-bold text-foreground/90 text-xs uppercase tracking-wider">
                  Details
                </TableHead>
                <TableHead className="font-bold text-foreground/90 text-xs uppercase tracking-wider">
                  Generator
                </TableHead>
                <TableHead className="font-bold text-foreground/90 text-xs uppercase tracking-wider text-right pr-6">
                  Actions
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paged.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={7}
                    className="text-center text-muted-foreground py-10"
                  >
                    No maintenance services found for selected range.
                  </TableCell>
                </TableRow>
              ) : (
                paged.map((log) => (
                  <TableRow key={log.id}>
                    <TableCell className="text-sm pl-6">
                      {formatDate(log.serviceDate)}
                    </TableCell>
                    <TableCell className="font-semibold text-sm capitalize">
                      {log.serviceType}
                    </TableCell>
                    <TableCell className="font-mono text-sm font-semibold">
                      {formatCurrency(log.cost, log.currency)}
                    </TableCell>
                    <TableCell className="text-sm">{log.performedBy || "—"}</TableCell>
                    <TableCell className="text-xs text-muted-foreground max-w-xs truncate">
                      {log.details || "—"}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {genName(log.generatorId)}
                    </TableCell>
                    <TableCell className="text-right pr-6">
                      <div className="flex justify-end gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-primary cursor-pointer"
                          onClick={() => onViewItem({ type: "maintenance", data: log })}
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive cursor-pointer"
                          onClick={() => onDeleteMaintenance(log)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        <div className="md:hidden space-y-3">
          {paged.length === 0 ? (
            <div className="h-32 flex items-center justify-center text-muted-foreground italic text-sm bg-muted/5 rounded-xl border border-dashed">
              No maintenance services found for selected range.
            </div>
          ) : (
            paged.map((log) => (
              <div
                key={log.id}
                className="bg-muted/10 rounded-xl p-4 border border-muted-foreground/10 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[10px] uppercase font-bold text-muted-foreground">
                      Service Date
                    </p>
                    <p className="font-semibold text-sm">{formatDate(log.serviceDate)}</p>
                  </div>
                  <Badge className="bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20 px-2 py-0.5 text-[10px] font-bold capitalize">
                    {log.serviceType}
                  </Badge>
                </div>
                <div className="grid grid-cols-2 gap-4 py-2 border-y border-dashed">
                  <div>
                    <p className="text-[10px] uppercase font-bold text-muted-foreground mb-0.5">
                      Cost
                    </p>
                    <p className="font-mono text-xs font-bold">
                      {formatCurrency(log.cost, log.currency)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase font-bold text-muted-foreground mb-0.5">
                      Performed By
                    </p>
                    <p className="text-xs font-semibold">{log.performedBy || "—"}</p>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <p className="text-[10px] uppercase font-bold text-muted-foreground mb-0.5">
                      Details
                    </p>
                    <p className="text-xs text-muted-foreground truncate">
                      {log.details || "—"}
                    </p>
                  </div>
                  <div className="flex gap-1 shrink-0">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-primary cursor-pointer"
                      onClick={() => onViewItem({ type: "maintenance", data: log })}
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-destructive cursor-pointer"
                      onClick={() => onDeleteMaintenance(log)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {totalPages > 1 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t mt-4">
            <p className="text-xs text-muted-foreground">
              Showing <strong>{(safePage - 1) * pageSize + 1}</strong>–
              <strong>{Math.min(safePage * pageSize, filteredMaint.length)}</strong> of{" "}
              <strong>{filteredMaint.length}</strong> records
            </p>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 px-2 cursor-pointer"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-4 w-4" /> Prev
              </Button>
              {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => i + 1).map(
                (p) => (
                  <Button
                    key={p}
                    type="button"
                    variant={p === safePage ? "default" : "outline"}
                    size="sm"
                    className="h-8 w-8 p-0 cursor-pointer"
                    onClick={() => setPage(p)}
                  >
                    {p}
                  </Button>
                )
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 px-2 cursor-pointer"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Equipment Registry Tab Content
// ---------------------------------------------------------------------------

interface EquipmentTabProps {
  generators: GeneratorDto[];
  selectedGeneratorId: string;
  onSelectGenerator: (id: string) => void;
  onAddGenerator: () => void;
  onEditGenerator: (gen: GeneratorDto) => void;
  onViewItem: (item: GeneratorViewItem) => void;
}

export function GeneratorEquipmentTab({
  generators,
  selectedGeneratorId,
  onSelectGenerator,
  onAddGenerator,
  onEditGenerator,
  onViewItem,
}: EquipmentTabProps) {
  return (
    <Card className="bg-card/45 border-border/50 shadow-sm overflow-hidden">
      <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border/40 pb-4">
        <div>
          <CardTitle className="text-base font-semibold">
            Generators Equipment Registry
          </CardTitle>
          <CardDescription>
            Manage generator units, specifications, and fuel capacity parameters.
          </CardDescription>
        </div>
        <Button
          type="button"
          onClick={onAddGenerator}
          className="w-full sm:w-auto cursor-pointer"
        >
          <Plus className="h-4 w-4 mr-1.5" /> Add Generator
        </Button>
      </CardHeader>

      <CardContent className="p-3 md:p-6 md:pt-1">
        <div className="hidden md:block overflow-x-auto scrollbar-hide -mx-6">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50 hover:bg-muted/50">
                <TableHead className="font-bold text-foreground/90 text-xs uppercase tracking-wider pl-6">
                  Generator Name
                </TableHead>
                <TableHead className="font-bold text-foreground/90 text-xs uppercase tracking-wider">
                  Engine Model
                </TableHead>
                <TableHead className="font-bold text-foreground/90 text-xs uppercase tracking-wider">
                  Capacity
                </TableHead>
                <TableHead className="font-bold text-foreground/90 text-xs uppercase tracking-wider">
                  Fuel Type
                </TableHead>
                <TableHead className="font-bold text-foreground/90 text-xs uppercase tracking-wider">
                  Tank Capacity
                </TableHead>
                <TableHead className="font-bold text-foreground/90 text-xs uppercase tracking-wider">
                  Status
                </TableHead>
                <TableHead className="font-bold text-foreground/90 text-xs uppercase tracking-wider text-right pr-6">
                  Actions
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {generators.map((g) => {
                const isSelected = g.id === selectedGeneratorId;
                return (
                  <TableRow key={g.id}>
                    <TableCell className="font-semibold text-sm pl-6">
                      <div className="flex items-center gap-2">
                        <span>{g.name}</span>
                        {isSelected && generators.length > 1 && (
                          <Badge
                            variant="secondary"
                            className="text-[10px] gap-1 font-normal"
                          >
                            <Check className="h-2.5 w-2.5" /> Viewing
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {g.model || "—"}
                    </TableCell>
                    <TableCell className="text-sm font-medium">
                      {g.capacity || "—"}
                    </TableCell>
                    <TableCell className="capitalize text-xs">
                      <Badge variant="outline">{g.fuelType.toLowerCase()}</Badge>
                    </TableCell>
                    <TableCell className="font-mono text-sm">
                      {g.fuelCapacity} Liters
                    </TableCell>
                    <TableCell>{renderStatusBadge(g.status)}</TableCell>
                    <TableCell className="text-right pr-6">
                      <div className="flex justify-end gap-1">
                        {!isSelected && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-8 text-xs cursor-pointer"
                            onClick={() => onSelectGenerator(g.id)}
                          >
                            Select
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-primary cursor-pointer"
                          onClick={() => onViewItem({ type: "equipment", data: g })}
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-muted-foreground cursor-pointer"
                          onClick={() => onEditGenerator(g)}
                        >
                          <Edit className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>

        <div className="md:hidden space-y-3">
          {generators.map((g) => (
            <div
              key={g.id}
              className="bg-muted/10 rounded-xl p-4 border border-muted-foreground/10 space-y-3"
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-semibold text-sm">{g.name}</p>
                  <p className="text-[10px] text-muted-foreground">{g.model || "—"}</p>
                </div>
                {renderStatusBadge(g.status)}
              </div>
              <div className="grid grid-cols-3 gap-3 py-2 border-y border-dashed">
                <div>
                  <p className="text-[10px] uppercase font-bold text-muted-foreground mb-0.5">
                    Capacity
                  </p>
                  <p className="text-xs font-bold">{g.capacity || "—"}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase font-bold text-muted-foreground mb-0.5">
                    Fuel
                  </p>
                  <p className="text-xs font-bold capitalize">
                    {g.fuelType.toLowerCase()}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase font-bold text-muted-foreground mb-0.5">
                    Tank
                  </p>
                  <p className="text-xs font-bold">{g.fuelCapacity} L</p>
                </div>
              </div>
              <div className="flex items-center justify-end gap-1">
                {g.id !== selectedGeneratorId && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 text-xs mr-auto cursor-pointer"
                    onClick={() => onSelectGenerator(g.id)}
                  >
                    Switch Active
                  </Button>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-primary cursor-pointer"
                  onClick={() => onViewItem({ type: "equipment", data: g })}
                >
                  <Eye className="h-3.5 w-3.5" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-muted-foreground cursor-pointer"
                  onClick={() => onEditGenerator(g)}
                >
                  <Edit className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
