"use client";

import * as React from "react";
import { Clock, Coins, Fuel, Wrench } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface GeneratorStatsSummary {
  totalRuntimeMinutes: number;
  maxRunMinutes: number;
  totalPetrolLiters: number;
  totalMobilLiters: number;
  totalCostBDT: number;
  totalCostUSD: number;
  maxFuelQuantity: number;
}

export interface GeneratorFuelEstimate {
  used: number;
  remaining: number;
  added: number;
  minutes: number;
  percentage: number;
  date: string | null;
}

export interface RunChartPoint {
  date: string;
  outage: number;
  testing: number;
  maintenance: number;
}

export interface FuelChartPoint {
  date: string;
  petrol: number;
  mobil: number;
}

interface TooltipPayloadEntry {
  name?: string;
  value?: number | string;
  color?: string;
  fill?: string;
}

interface ChartTooltipProps {
  active?: boolean;
  payload?: TooltipPayloadEntry[];
  label?: string;
  unit: string;
}

function ChartTooltip({ active, payload, label, unit }: ChartTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="bg-background/95 border border-border/80 shadow-xl rounded-xl p-3 backdrop-blur-sm text-xs font-medium">
      <p className="font-bold text-muted-foreground mb-1.5">{label}</p>
      <div className="space-y-1.5">
        {payload.map((entry) => (
          <div
            key={entry.name ?? "series"}
            className="flex items-center justify-between gap-4"
          >
            <div className="flex items-center gap-1.5">
              <div
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: entry.color || entry.fill || "#3b82f6" }}
              />
              <span className="text-muted-foreground">{entry.name}</span>
            </div>
            <span className="font-mono font-bold text-foreground">
              {entry.value} {unit}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function formatGeneratorRuntime(minutes: number | null): string {
  if (minutes === null || minutes === undefined) return "—";
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h} hr` : `${h} hr ${m} min`;
}

interface GeneratorOverviewTabProps {
  stats: GeneratorStatsSummary;
  fuelEstimation: GeneratorFuelEstimate;
  runCount: number;
  refuelCount: number;
  runChartData: RunChartPoint[];
  fuelChartData: FuelChartPoint[];
}

export function GeneratorOverviewTab({
  stats,
  fuelEstimation,
  runCount,
  refuelCount,
  runChartData,
  fuelChartData,
}: GeneratorOverviewTabProps) {
  return (
    <div className="space-y-6">
      {/* v1 5-Column KPI Metrics Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        <Card className="bg-card/45 border-border/50 shadow-sm">
          <CardContent className="p-4 flex flex-col justify-between h-full">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Total Runtime
                </p>
                <p className="text-lg sm:text-xl font-bold mt-1.5 leading-none">
                  {formatGeneratorRuntime(stats.totalRuntimeMinutes)}
                </p>
              </div>
              <div className="p-2.5 bg-primary/10 text-primary rounded-xl shrink-0">
                <Clock className="h-5 w-5" />
              </div>
            </div>
            <p className="text-[10px] text-muted-foreground font-semibold mt-3">
              Aggregated run duration
            </p>
          </CardContent>
        </Card>

        <Card className="bg-card/45 border-border/50 shadow-sm">
          <CardContent className="p-4 flex flex-col justify-between h-full">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Petrol Purchased
                </p>
                <p className="text-lg sm:text-xl font-bold mt-1.5 leading-none">
                  {stats.totalPetrolLiters.toFixed(1)} L
                </p>
              </div>
              <div className="p-2.5 bg-amber-500/10 text-amber-500 rounded-xl shrink-0">
                <Fuel className="h-5 w-5" />
              </div>
            </div>
            <p className="text-[10px] text-muted-foreground font-semibold mt-3">
              Petrol account inventory
            </p>
          </CardContent>
        </Card>

        <Card className="bg-card/45 border-border/50 shadow-sm">
          <CardContent className="p-4 flex flex-col justify-between h-full">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Mobil Purchased
                </p>
                <p className="text-lg sm:text-xl font-bold mt-1.5 leading-none">
                  {stats.totalMobilLiters.toFixed(1)} L
                </p>
              </div>
              <div className="p-2.5 bg-purple-500/10 text-purple-600 dark:text-purple-400 rounded-xl shrink-0">
                <Wrench className="h-5 w-5" />
              </div>
            </div>
            <p className="text-[10px] text-muted-foreground font-semibold mt-3">
              Engine Lubricant oil logs
            </p>
          </CardContent>
        </Card>

        <Card className="bg-card/45 border-border/50 shadow-sm">
          <CardContent className="p-4 flex flex-col justify-between h-full">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Total Cost
                </p>
                <p className="text-lg sm:text-xl font-bold mt-1.5 leading-none">
                  {formatCurrency(stats.totalCostBDT, "BDT")}
                  {stats.totalCostUSD > 0 &&
                    ` + ${formatCurrency(stats.totalCostUSD, "USD")}`}
                </p>
              </div>
              <div className="p-2.5 bg-emerald-500/10 text-emerald-500 rounded-xl shrink-0">
                <Coins className="h-5 w-5" />
              </div>
            </div>
            <p className="text-[10px] text-muted-foreground font-semibold mt-3">
              Petrol + Mobil expenses
            </p>
          </CardContent>
        </Card>

        <Card className="bg-card/45 border-border/50 shadow-sm">
          <CardContent className="p-4 flex flex-col justify-between h-full">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Est. Fuel Status
                </p>
                <p className="text-lg sm:text-xl font-bold mt-1.5 leading-none">
                  {fuelEstimation.date
                    ? `${fuelEstimation.remaining.toFixed(1)} L`
                    : "No Refuel"}
                </p>
              </div>
              <div
                className={cn(
                  "p-2.5 rounded-xl shrink-0",
                  !fuelEstimation.date
                    ? "bg-muted text-muted-foreground"
                    : fuelEstimation.percentage > 50
                      ? "bg-green-500/10 text-green-500"
                      : fuelEstimation.percentage > 20
                        ? "bg-amber-500/10 text-amber-500"
                        : "bg-rose-500/10 text-rose-500"
                )}
              >
                <Fuel className="h-5 w-5" />
              </div>
            </div>
            {fuelEstimation.date ? (
              <div className="mt-3">
                <div className="flex justify-between text-[10px] text-muted-foreground font-semibold">
                  <span>USED: {fuelEstimation.used.toFixed(1)}L</span>
                  <span>{Math.round(fuelEstimation.percentage)}% LEFT</span>
                </div>
                <div className="w-full bg-muted h-1 rounded-full mt-1.5 overflow-hidden">
                  <div
                    className={cn(
                      "h-full rounded-full transition-all duration-500",
                      fuelEstimation.percentage > 50
                        ? "bg-green-500"
                        : fuelEstimation.percentage > 20
                          ? "bg-amber-500"
                          : "bg-rose-500"
                    )}
                    style={{
                      width: `${Math.min(100, fuelEstimation.percentage)}%`,
                    }}
                  />
                </div>
              </div>
            ) : (
              <p className="text-[10px] text-muted-foreground font-semibold mt-3">
                No recent refueling log found
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* v1 2-Column Gradient Recharts BarCharts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="bg-card/45 border-border/50 shadow-sm">
          <CardHeader className="py-5 border-b border-border/40">
            <div className="flex flex-row justify-between items-center gap-2 flex-wrap w-full">
              <CardTitle className="text-base font-semibold">
                Grid Outage Runs (Minutes)
              </CardTitle>
              {runChartData.length > 0 && (
                <div className="flex items-center gap-3 sm:gap-4 shrink-0 text-right">
                  <div>
                    <p className="text-[9px] sm:text-[10px] text-muted-foreground uppercase font-bold tracking-wider">
                      Total Runs
                    </p>
                    <p className="text-xs sm:text-sm font-bold text-foreground mt-0.5">
                      {runCount}
                    </p>
                  </div>
                  <div className="h-8 w-px bg-border" />
                  <div>
                    <p className="text-[9px] sm:text-[10px] text-muted-foreground uppercase font-bold tracking-wider">
                      Avg. Session
                    </p>
                    <p className="text-xs sm:text-sm font-bold text-primary mt-0.5">
                      {formatGeneratorRuntime(
                        Math.round(stats.totalRuntimeMinutes / (runCount || 1))
                      )}
                    </p>
                  </div>
                  <div className="h-8 w-px bg-border" />
                  <div>
                    <p className="text-[9px] sm:text-[10px] text-muted-foreground uppercase font-bold tracking-wider">
                      Longest Run
                    </p>
                    <p className="text-xs sm:text-sm font-bold text-amber-500 mt-0.5">
                      {formatGeneratorRuntime(stats.maxRunMinutes)}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </CardHeader>
          <CardContent className="h-[300px] pt-4">
            {runChartData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-muted-foreground text-xs">
                No runs recorded yet
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={runChartData}>
                  <defs>
                    <linearGradient id="colorOutage" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.95} />
                      <stop offset="95%" stopColor="#2563eb" stopOpacity={0.35} />
                    </linearGradient>
                    <linearGradient id="colorTesting" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.95} />
                      <stop offset="95%" stopColor="#d97706" stopOpacity={0.35} />
                    </linearGradient>
                    <linearGradient id="colorMaintenance" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.95} />
                      <stop offset="95%" stopColor="#7c3aed" stopOpacity={0.35} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.25} />
                  <XAxis dataKey="date" fontSize={11} stroke="#888888" />
                  <YAxis
                    fontSize={11}
                    stroke="#888888"
                    label={{
                      value: "Minutes",
                      angle: -90,
                      position: "insideLeft",
                      style: { fontSize: 10 },
                    }}
                  />
                  <Tooltip content={<ChartTooltip unit="min" />} />
                  <Legend
                    verticalAlign="top"
                    height={36}
                    iconType="circle"
                    iconSize={8}
                    wrapperStyle={{ fontSize: 12 }}
                  />
                  <Bar
                    dataKey="outage"
                    name="Outage Run"
                    fill="url(#colorOutage)"
                    radius={[4, 4, 0, 0]}
                    stackId="a"
                  />
                  <Bar
                    dataKey="testing"
                    name="Testing"
                    fill="url(#colorTesting)"
                    radius={[4, 4, 0, 0]}
                    stackId="a"
                  />
                  <Bar
                    dataKey="maintenance"
                    name="Service Test"
                    fill="url(#colorMaintenance)"
                    radius={[4, 4, 0, 0]}
                    stackId="a"
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="bg-card/45 border-border/50 shadow-sm">
          <CardHeader className="py-5 border-b border-border/40">
            <div className="flex flex-row justify-between items-center gap-2 flex-wrap w-full">
              <CardTitle className="text-base font-semibold">
                Fuel & Mobil Accounts (Liters)
              </CardTitle>
              {fuelChartData.length > 0 && (
                <div className="flex items-center gap-3 sm:gap-4 shrink-0 text-right">
                  <div>
                    <p className="text-[9px] sm:text-[10px] text-muted-foreground uppercase font-bold tracking-wider">
                      Purchases
                    </p>
                    <p className="text-xs sm:text-sm font-bold text-foreground mt-0.5">
                      {refuelCount}
                    </p>
                  </div>
                  <div className="h-8 w-px bg-border" />
                  <div>
                    <p className="text-[9px] sm:text-[10px] text-muted-foreground uppercase font-bold tracking-wider">
                      Avg. Fill
                    </p>
                    <p className="text-xs sm:text-sm font-bold text-emerald-500 mt-0.5">
                      {(
                        (stats.totalPetrolLiters + stats.totalMobilLiters) /
                        (refuelCount || 1)
                      ).toFixed(1)}{" "}
                      L
                    </p>
                  </div>
                  <div className="h-8 w-px bg-border" />
                  <div>
                    <p className="text-[9px] sm:text-[10px] text-muted-foreground uppercase font-bold tracking-wider">
                      Largest Fill
                    </p>
                    <p className="text-xs sm:text-sm font-bold text-purple-500 mt-0.5">
                      {stats.maxFuelQuantity.toFixed(1)} L
                    </p>
                  </div>
                </div>
              )}
            </div>
          </CardHeader>
          <CardContent className="h-[300px] pt-4">
            {fuelChartData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-muted-foreground text-xs">
                No refueling recorded yet
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={fuelChartData}>
                  <defs>
                    <linearGradient id="colorPetrol" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.95} />
                      <stop offset="95%" stopColor="#059669" stopOpacity={0.35} />
                    </linearGradient>
                    <linearGradient id="colorMobil" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#a855f7" stopOpacity={0.95} />
                      <stop offset="95%" stopColor="#891bca" stopOpacity={0.35} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.25} />
                  <XAxis dataKey="date" fontSize={11} stroke="#888888" />
                  <YAxis
                    fontSize={11}
                    stroke="#888888"
                    label={{
                      value: "Liters",
                      angle: -90,
                      position: "insideLeft",
                      style: { fontSize: 10 },
                    }}
                  />
                  <Tooltip content={<ChartTooltip unit="L" />} />
                  <Legend
                    verticalAlign="top"
                    height={36}
                    iconType="circle"
                    iconSize={8}
                    wrapperStyle={{ fontSize: 12 }}
                  />
                  <Bar
                    dataKey="petrol"
                    name="Petrol (Fuel)"
                    fill="url(#colorPetrol)"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="mobil"
                    name="Mobil (Engine Oil)"
                    fill="url(#colorMobil)"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
