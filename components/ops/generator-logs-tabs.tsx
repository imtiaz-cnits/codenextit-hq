"use client";

import * as React from "react";
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit,
  Eye,
  Fuel,
  Search,
  Settings,
  Trash2,
  TrendingUp,
  Wrench,
  X,
} from "lucide-react";
import type {
  GeneratorDto,
  GeneratorMaintenanceLogDto,
  GeneratorRefuelingLogDto,
  GeneratorRunLogDto,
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
import { FlatDatePicker } from "@/components/ui/flat-date-picker";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { GeneratorViewItem } from "./generator-dialogs";
import {
  formatGeneratorRuntime,
  GeneratorOverviewTab,
  type FuelChartPoint,
  type GeneratorFuelEstimate,
  type GeneratorStatsSummary,
  type RunChartPoint,
} from "./generator-overview-tab";
import {
  GeneratorEquipmentTab,
  GeneratorRefuelingTab,
  GeneratorServiceTab,
  type OilChangeStats,
} from "./generator-register-tabs";

interface GeneratorLogsTabsProps {
  generators: GeneratorDto[];
  selectedGenerator: GeneratorDto;
  activeRun: GeneratorRunLogDto | null;
  runLogs: GeneratorRunLogDto[];
  refuelingLogs: GeneratorRefuelingLogDto[];
  maintenanceLogs: GeneratorMaintenanceLogDto[];
  rangeStart: string;
  rangeEnd: string;
  onRangeChange: (start: string, end: string) => void;
  onSelectGenerator: (id: string) => void;
  onAddGenerator: () => void;
  onEditGenerator: (gen: GeneratorDto) => void;
  onViewItem: (item: GeneratorViewItem) => void;
  onEditRun: (run: GeneratorRunLogDto) => void;
  onDeleteRun: (run: GeneratorRunLogDto) => void;
  onDeleteRefueling: (log: GeneratorRefuelingLogDto) => void;
  onDeleteMaintenance: (log: GeneratorMaintenanceLogDto) => void;
}

function isMobilItem(itemType: string): boolean {
  const lower = (itemType || "").toLowerCase();
  return lower.includes("mobil") || lower.includes("oil");
}

export function GeneratorLogsTabs({
  generators,
  selectedGenerator,
  activeRun,
  runLogs,
  refuelingLogs,
  maintenanceLogs,
  rangeStart,
  rangeEnd,
  onRangeChange,
  onSelectGenerator,
  onAddGenerator,
  onEditGenerator,
  onViewItem,
  onEditRun,
  onDeleteRun,
  onDeleteRefueling,
  onDeleteMaintenance,
}: GeneratorLogsTabsProps) {
  const [search, setSearch] = React.useState("");
  const [pageSize, setPageSize] = React.useState(20);
  const [runPage, setRunPage] = React.useState(1);

  const generatorNameById = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const g of generators) map.set(g.id, g.name);
    return map;
  }, [generators]);

  // Exact v1 summary stats
  const stats = React.useMemo<GeneratorStatsSummary>(() => {
    let totalRuntimeMinutes = 0;
    let maxRunMinutes = 0;
    for (const run of runLogs) {
      const m = run.durationMinutes ?? 0;
      totalRuntimeMinutes += m;
      if (m > maxRunMinutes) maxRunMinutes = m;
    }

    let totalPetrolLiters = 0;
    let totalMobilLiters = 0;
    let totalCostBDT = 0;
    let totalCostUSD = 0;
    let maxFuelQuantity = 0;

    for (const log of refuelingLogs) {
      if (isMobilItem(log.itemType)) totalMobilLiters += log.litersAdded;
      else totalPetrolLiters += log.litersAdded;

      if (log.currency === "USD") totalCostUSD += log.cost;
      else totalCostBDT += log.cost;

      if (log.litersAdded > maxFuelQuantity) maxFuelQuantity = log.litersAdded;
    }

    return {
      totalRuntimeMinutes,
      maxRunMinutes,
      totalPetrolLiters,
      totalMobilLiters,
      totalCostBDT,
      totalCostUSD,
      maxFuelQuantity,
    };
  }, [runLogs, refuelingLogs]);

  // Exact v1 fuel estimation (1.25 L/hr burn rate since latest non-mobil refuel)
  const fuelEstimation = React.useMemo<GeneratorFuelEstimate>(() => {
    const fuelLogs = refuelingLogs.filter((l) => !isMobilItem(l.itemType));
    const lastFuel = fuelLogs[0];
    if (!lastFuel) {
      return {
        used: 0,
        remaining: 0,
        added: 0,
        minutes: 0,
        percentage: 0,
        date: null,
      };
    }

    const refuelTime = new Date(lastFuel.refueledAt).getTime();
    let minutesSince = 0;
    for (const run of runLogs) {
      const runTime = new Date(run.startedAt).getTime();
      if (runTime > refuelTime) {
        if (run.durationMinutes !== null) {
          minutesSince += run.durationMinutes;
        } else if (activeRun && run.id === activeRun.id) {
          minutesSince += Math.max(
            0,
            Math.floor((Date.now() - new Date(run.startedAt).getTime()) / 60000)
          );
        }
      }
    }

    const used = (minutesSince / 60) * 1.25;
    const remaining = Math.max(0, lastFuel.litersAdded - used);
    const percentage =
      lastFuel.litersAdded > 0 ? (remaining / lastFuel.litersAdded) * 100 : 0;

    return {
      used,
      remaining,
      added: lastFuel.litersAdded,
      minutes: minutesSince,
      percentage,
      date: lastFuel.refueledAt,
    };
  }, [refuelingLogs, runLogs, activeRun]);

  // Exact v1 oil change tracker (50 hrs or 6 months since last oil service)
  const oilChangeStats = React.useMemo<OilChangeStats>(() => {
    const lastOil = maintenanceLogs.find((m) =>
      m.serviceType.toLowerCase().includes("oil")
    );
    if (!lastOil) {
      return {
        lastDate: null,
        nextDate: null,
        runtimeSince: 0,
        remainingHours: 50,
        status: "none",
      };
    }

    const oilTime = new Date(lastOil.serviceDate).getTime();
    let minutesSince = 0;
    for (const run of runLogs) {
      if (new Date(run.startedAt).getTime() > oilTime && run.durationMinutes !== null) {
        minutesSince += run.durationMinutes;
      }
    }

    const runtimeSince = minutesSince / 60;
    const remainingHours = Math.max(0, 50 - runtimeSince);

    const nextD = new Date(lastOil.serviceDate);
    nextD.setMonth(nextD.getMonth() + 6);
    const nextDate = nextD.toISOString().split("T")[0];

    const nowMs = Date.now();
    const limitMs = nextD.getTime();
    const isOverTime = nowMs > limitMs;
    const isNearTime = nowMs > limitMs - 15 * 24 * 60 * 60 * 1000;

    let status: "good" | "warning" | "critical" = "good";
    if (remainingHours <= 5 || isOverTime) status = "critical";
    else if (remainingHours <= 15 || isNearTime) status = "warning";

    return {
      lastDate: lastOil.serviceDate,
      nextDate,
      runtimeSince,
      remainingHours,
      status,
    };
  }, [maintenanceLogs, runLogs]);

  // Exact v1 Chart Datasets
  const runChartData = React.useMemo<RunChartPoint[]>(() => {
    const map: Record<string, RunChartPoint> = {};
    const recent = [...runLogs].slice(0, 15).reverse();
    for (const log of recent) {
      const dateStr = formatDate(log.date || log.startedAt);
      if (!map[dateStr]) {
        map[dateStr] = { date: dateStr, outage: 0, testing: 0, maintenance: 0 };
      }
      const mins = log.durationMinutes ?? 0;
      const p = log.purpose.toLowerCase();
      if (p === "testing") map[dateStr].testing += mins;
      else if (p === "maintenance") map[dateStr].maintenance += mins;
      else map[dateStr].outage += mins;
    }
    return Object.values(map);
  }, [runLogs]);

  const fuelChartData = React.useMemo<FuelChartPoint[]>(() => {
    const map: Record<string, FuelChartPoint> = {};
    const recent = [...refuelingLogs].slice(0, 15).reverse();
    for (const log of recent) {
      const dateStr = formatDate(log.refueledAt);
      if (!map[dateStr]) {
        map[dateStr] = { date: dateStr, petrol: 0, mobil: 0 };
      }
      if (isMobilItem(log.itemType)) map[dateStr].mobil += log.litersAdded;
      else map[dateStr].petrol += log.litersAdded;
    }
    return Object.values(map);
  }, [refuelingLogs]);

  const q = search.trim().toLowerCase();

  const filteredRuns = React.useMemo(() => {
    if (!q) return runLogs;
    return runLogs.filter(
      (r) =>
        r.date.toLowerCase().includes(q) ||
        r.operatorName.toLowerCase().includes(q) ||
        (r.signedByName ?? "").toLowerCase().includes(q) ||
        r.purpose.toLowerCase().includes(q) ||
        (r.notes ?? "").toLowerCase().includes(q)
    );
  }, [runLogs, q]);

  const filteredRefuels = React.useMemo(() => {
    if (!q) return refuelingLogs;
    return refuelingLogs.filter(
      (f) =>
        f.itemType.toLowerCase().includes(q) ||
        (f.vendor ?? "").toLowerCase().includes(q) ||
        (f.notes ?? "").toLowerCase().includes(q)
    );
  }, [refuelingLogs, q]);

  const filteredMaint = React.useMemo(() => {
    if (!q) return maintenanceLogs;
    return maintenanceLogs.filter(
      (m) =>
        m.serviceType.toLowerCase().includes(q) ||
        (m.performedBy ?? "").toLowerCase().includes(q) ||
        (m.details ?? "").toLowerCase().includes(q) ||
        m.serviceDate.toLowerCase().includes(q)
    );
  }, [maintenanceLogs, q]);

  React.useEffect(() => {
    setRunPage(1);
  }, [q, pageSize, selectedGenerator.id]);

  const totalRunPages = Math.max(1, Math.ceil(filteredRuns.length / pageSize));
  const safeRunPage = Math.min(runPage, totalRunPages);
  const pagedRuns = filteredRuns.slice(
    (safeRunPage - 1) * pageSize,
    safeRunPage * pageSize
  );

  const genName = React.useCallback(
    (id: string) => generatorNameById.get(id) ?? selectedGenerator.name,
    [generatorNameById, selectedGenerator.name]
  );

  return (
    <Tabs defaultValue="overview" className="space-y-6">
      {/* Exact v1 5-Tab Bar (the reference template in .agents/rules/cnit.md) */}
      <div className="overflow-x-auto pb-2 -mx-4 px-4 md:mx-0 md:px-0 scrollbar-hide bg-transparent border-none">
        <TabsList className="inline-flex w-auto md:grid md:w-full md:max-w-[750px] p-1 h-auto bg-card/75 border border-primary/12 rounded-2xl cnit-glow-surface gap-1 whitespace-nowrap md:grid-cols-5">
          <TabsTrigger
            value="overview"
            className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
          >
            <Activity className="h-4 w-4" /> Overview
          </TabsTrigger>
          <TabsTrigger
            value="runs"
            className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
          >
            <Clock className="h-4 w-4" /> Run Logs
          </TabsTrigger>
          <TabsTrigger
            value="refuels"
            className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
          >
            <Fuel className="h-4 w-4" /> Refueling
          </TabsTrigger>
          <TabsTrigger
            value="maintenance"
            className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
          >
            <Wrench className="h-4 w-4" /> Service
          </TabsTrigger>
          <TabsTrigger
            value="inventory"
            className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
          >
            <Settings className="h-4 w-4" /> Equipment
          </TabsTrigger>
        </TabsList>
      </div>

      {/* TAB 1: OVERVIEW */}
      <TabsContent value="overview" className="outline-none mt-0">
        <GeneratorOverviewTab
          stats={stats}
          fuelEstimation={fuelEstimation}
          runCount={runLogs.length}
          refuelCount={refuelingLogs.length}
          runChartData={runChartData}
          fuelChartData={fuelChartData}
        />
      </TabsContent>

      {/* TAB 2: RUN LOGS */}
      <TabsContent value="runs" className="outline-none space-y-4 mt-0">
        <Card className="bg-card/60 border-border/60 shadow-sm overflow-hidden">
          <CardHeader className="flex flex-col gap-4 border-b border-border/40 pb-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <CardTitle className="text-base font-semibold">Outage Run Logs</CardTitle>
                <CardDescription>
                  Grid outage logs matching your handwritten register layout.
                </CardDescription>
              </div>
              <div className="flex items-center gap-3 flex-wrap">
                {fuelEstimation.date && (
                  <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-amber-500/5 border border-amber-500/20">
                    <Fuel className="h-4 w-4 text-amber-500" />
                    <div>
                      <p className="text-[10px] uppercase font-bold text-muted-foreground">
                        Est. Fuel Remaining
                      </p>
                      <p className="text-sm font-bold text-amber-600 dark:text-amber-400 font-mono">
                        {fuelEstimation.remaining.toFixed(1)}L{" "}
                        <span className="text-[10px] font-normal text-muted-foreground">
                          / {fuelEstimation.added.toFixed(1)}L
                        </span>
                      </p>
                    </div>
                  </div>
                )}
                {fuelEstimation.date && (
                  <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-purple-500/5 border border-purple-500/20">
                    <TrendingUp className="h-4 w-4 text-purple-500" />
                    <div>
                      <p className="text-[10px] uppercase font-bold text-muted-foreground">
                        Used Since Refuel
                      </p>
                      <p className="text-sm font-bold text-purple-600 dark:text-purple-400 font-mono">
                        {fuelEstimation.used.toFixed(1)}L{" "}
                        <span className="text-[10px] font-normal text-muted-foreground">
                          ({formatGeneratorRuntime(fuelEstimation.minutes)})
                        </span>
                      </p>
                    </div>
                  </div>
                )}
                <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-primary/5 border border-primary/20">
                  <Clock className="h-4 w-4 text-primary" />
                  <div>
                    <p className="text-[10px] uppercase font-bold text-muted-foreground">
                      Lifetime Duration
                    </p>
                    <p className="text-sm font-bold text-primary font-mono">
                      {formatGeneratorRuntime(stats.totalRuntimeMinutes)}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
              <div className="relative flex-1 max-w-xs">
                <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search operator, date, notes..."
                  className="pl-8 h-10 rounded-xl text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
                <div className="sm:w-[155px]">
                  <FlatDatePicker
                    date={rangeStart}
                    onChange={(d) => onRangeChange(d, rangeEnd)}
                    placeholder="From date"
                  />
                </div>
                <div className="sm:w-[155px]">
                  <FlatDatePicker
                    date={rangeEnd}
                    onChange={(d) => onRangeChange(rangeStart, d)}
                    placeholder="To date"
                  />
                </div>
                {(rangeStart || rangeEnd) && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => onRangeChange("", "")}
                    className="h-9 text-xs cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5 mr-1" /> Reset
                  </Button>
                )}
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-3 md:p-6 md:pt-1">
            <div className="hidden md:block overflow-x-auto scrollbar-hide -mx-6">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/50 hover:bg-muted/50">
                    <TableHead className="font-bold text-foreground/90 text-xs uppercase tracking-wider pl-6">
                      Date
                    </TableHead>
                    <TableHead className="font-bold text-foreground/90 text-xs uppercase tracking-wider">
                      Opr. Person
                    </TableHead>
                    <TableHead className="font-bold text-foreground/90 text-xs uppercase tracking-wider">
                      Generator
                    </TableHead>
                    <TableHead className="font-bold text-foreground/90 text-xs uppercase tracking-wider">
                      On Time
                    </TableHead>
                    <TableHead className="font-bold text-foreground/90 text-xs uppercase tracking-wider">
                      Off Time
                    </TableHead>
                    <TableHead className="font-bold text-foreground/90 text-xs uppercase tracking-wider">
                      Total Duration
                    </TableHead>
                    <TableHead className="font-bold text-foreground/90 text-xs uppercase tracking-wider text-right pr-6">
                      Actions
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pagedRuns.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={7}
                        className="text-center text-muted-foreground py-10"
                      >
                        No logs found for selected range.
                      </TableCell>
                    </TableRow>
                  ) : (
                    pagedRuns.map((log) => (
                      <TableRow key={log.id}>
                        <TableCell className="font-semibold text-sm pl-6">
                          {formatDate(log.date || log.startedAt)}
                        </TableCell>
                        <TableCell className="text-sm font-semibold">
                          {log.operatorName || "—"}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {genName(log.generatorId)}
                        </TableCell>
                        <TableCell className="font-mono text-sm font-bold">
                          {log.onTime || "—"}
                        </TableCell>
                        <TableCell className="font-mono text-sm font-bold">
                          {log.offTime ? (
                            log.offTime
                          ) : (
                            <Badge className="bg-primary/15 text-primary border-primary/30 text-[10px] font-bold animate-pulse">
                              Active
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="font-mono text-sm font-bold text-primary">
                          {log.durationMinutes !== null
                            ? formatGeneratorRuntime(log.durationMinutes)
                            : "—"}
                        </TableCell>
                        <TableCell className="text-right pr-6">
                          <div className="flex justify-end gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-primary cursor-pointer"
                              onClick={() => onViewItem({ type: "run", data: log })}
                              title="View details"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </Button>
                            {log.stoppedAt !== null && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-muted-foreground cursor-pointer"
                                onClick={() => onEditRun(log)}
                                title="Edit run"
                              >
                                <Edit className="h-3.5 w-3.5" />
                              </Button>
                            )}
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-destructive cursor-pointer"
                              onClick={() => onDeleteRun(log)}
                              title="Delete run"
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
              {pagedRuns.length === 0 ? (
                <div className="h-32 flex items-center justify-center text-muted-foreground italic text-sm bg-muted/5 rounded-xl border border-dashed">
                  No logs found for selected range.
                </div>
              ) : (
                pagedRuns.map((log) => (
                  <div
                    key={log.id}
                    className="bg-muted/10 rounded-xl p-4 border border-muted-foreground/10 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-[10px] uppercase font-bold text-muted-foreground">
                          Date
                        </p>
                        <p className="font-semibold text-sm">
                          {formatDate(log.date || log.startedAt)}
                        </p>
                      </div>
                      <Badge
                        className={cn(
                          "px-2 py-0.5 text-[10px] font-bold border",
                          log.durationMinutes !== null
                            ? "bg-primary/10 text-primary border-primary/20"
                            : "bg-primary/15 text-primary border-primary/30 animate-pulse"
                        )}
                      >
                        {log.durationMinutes !== null
                          ? formatGeneratorRuntime(log.durationMinutes)
                          : "Running"}
                      </Badge>
                    </div>
                    <div className="grid grid-cols-2 gap-4 py-2 border-y border-dashed">
                      <div>
                        <p className="text-[10px] uppercase font-bold text-muted-foreground mb-0.5">
                          On Time
                        </p>
                        <p className="font-mono text-xs font-bold">{log.onTime || "—"}</p>
                      </div>
                      <div>
                        <p className="text-[10px] uppercase font-bold text-muted-foreground mb-0.5">
                          Off Time
                        </p>
                        <p className="font-mono text-xs font-bold">
                          {log.offTime ? (
                            log.offTime
                          ) : (
                            <span className="text-primary animate-pulse">Active</span>
                          )}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-[10px] uppercase font-bold text-muted-foreground mb-0.5">
                          Operator
                        </p>
                        <p className="text-sm font-semibold">
                          {log.operatorName || "—"}
                        </p>
                      </div>
                      <div className="flex gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-primary cursor-pointer"
                          onClick={() => onViewItem({ type: "run", data: log })}
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </Button>
                        {log.stoppedAt !== null && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-muted-foreground cursor-pointer"
                            onClick={() => onEditRun(log)}
                          >
                            <Edit className="h-3.5 w-3.5" />
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive cursor-pointer"
                          onClick={() => onDeleteRun(log)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {totalRunPages > 1 && (
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t mt-4">
                <div className="text-xs text-muted-foreground flex items-center flex-wrap gap-1">
                  <span>
                    Showing <strong>{(safeRunPage - 1) * pageSize + 1}</strong>–
                    <strong>
                      {Math.min(safeRunPage * pageSize, filteredRuns.length)}
                    </strong>{" "}
                    of <strong>{filteredRuns.length}</strong> records
                  </span>
                  <span className="ml-2">Show</span>
                  <Select
                    value={String(pageSize)}
                    onValueChange={(v) => setPageSize(Number(v))}
                  >
                    <SelectTrigger className="inline-flex w-[64px] h-7 mx-1 text-xs cursor-pointer">
                      <SelectValue placeholder="10" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="10">10</SelectItem>
                      <SelectItem value="20">20</SelectItem>
                      <SelectItem value="50">50</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 px-2 cursor-pointer"
                    disabled={safeRunPage <= 1}
                    onClick={() => setRunPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft className="h-4 w-4" /> Prev
                  </Button>
                  {Array.from(
                    { length: Math.min(totalRunPages, 5) },
                    (_, i) => i + 1
                  ).map((p) => (
                    <Button
                      key={p}
                      type="button"
                      variant={p === safeRunPage ? "default" : "outline"}
                      size="sm"
                      className="h-8 w-8 p-0 cursor-pointer"
                      onClick={() => setRunPage(p)}
                    >
                      {p}
                    </Button>
                  ))}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 px-2 cursor-pointer"
                    disabled={safeRunPage >= totalRunPages}
                    onClick={() => setRunPage((p) => Math.min(totalRunPages, p + 1))}
                  >
                    Next <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </TabsContent>

      {/* TAB 3: REFUELING */}
      <TabsContent value="refuels" className="outline-none mt-0">
        <GeneratorRefuelingTab
          allRefuelingLogs={refuelingLogs}
          filteredRefuels={filteredRefuels}
          stats={stats}
          pageSize={pageSize}
          genName={genName}
          onViewItem={onViewItem}
          onDeleteRefueling={onDeleteRefueling}
        />
      </TabsContent>

      {/* TAB 4: SERVICE */}
      <TabsContent value="maintenance" className="outline-none mt-0">
        <GeneratorServiceTab
          filteredMaint={filteredMaint}
          oilChangeStats={oilChangeStats}
          pageSize={pageSize}
          genName={genName}
          onViewItem={onViewItem}
          onDeleteMaintenance={onDeleteMaintenance}
        />
      </TabsContent>

      {/* TAB 5: EQUIPMENT */}
      <TabsContent value="inventory" className="outline-none mt-0">
        <GeneratorEquipmentTab
          generators={generators}
          selectedGeneratorId={selectedGenerator.id}
          onSelectGenerator={onSelectGenerator}
          onAddGenerator={onAddGenerator}
          onEditGenerator={onEditGenerator}
          onViewItem={onViewItem}
        />
      </TabsContent>
    </Tabs>
  );
}
