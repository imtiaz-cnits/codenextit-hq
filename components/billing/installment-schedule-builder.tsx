"use client";

import { useMemo } from "react";
import { Plus, Trash2 } from "lucide-react";
import type { InstallmentTrigger } from "@prisma/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FlatDatePicker } from "@/components/ui/flat-date-picker";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface DraftInstallmentRow {
  localId: string;
  title: string;
  amount: string;
  triggerType: InstallmentTrigger;
  dueDate: string;
}

export function createDraftInstallmentRow(index: number): DraftInstallmentRow {
  return {
    localId: `inst-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`,
    title: index === 0 ? "Advance Payment" : `Milestone ${index + 1}`,
    amount: "",
    triggerType: "DATE",
    dueDate: "",
  };
}

interface InstallmentScheduleBuilderProps {
  rows: DraftInstallmentRow[];
  currency: string;
  targetAmount: number;
  onChange: (next: DraftInstallmentRow[]) => void;
}

export function InstallmentScheduleBuilder({
  rows,
  currency,
  targetAmount,
  onChange,
}: InstallmentScheduleBuilderProps) {
  const scheduledTotal = useMemo(
    () => rows.reduce((sum, r) => sum + (Number(r.amount) || 0), 0),
    [rows]
  );
  const diff = Math.round((targetAmount - scheduledTotal) * 100) / 100;

  const updateRow = (
    localId: string,
    patch: Partial<Omit<DraftInstallmentRow, "localId">>
  ) => {
    onChange(rows.map((r) => (r.localId === localId ? { ...r, ...patch } : r)));
  };

  return (
    <div className="space-y-3 rounded-xl border border-border/60 bg-muted/20 p-3.5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wider">
            Installment Schedule
          </h4>
          <p className="text-[11px] text-muted-foreground">
            Split contract into date or milestone invoices.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 px-2 text-xs cursor-pointer"
          onClick={() => onChange([...rows, createDraftInstallmentRow(rows.length)])}
        >
          <Plus className="h-3.5 w-3.5 mr-1" /> Add Row
        </Button>
      </div>

      <div className="space-y-2.5">
        {rows.map((row, idx) => (
          <div
            key={row.localId}
            className="rounded-lg border border-border/50 bg-background/80 p-3 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-muted-foreground">
                Installment #{idx + 1}
              </span>
              {rows.length > 1 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 text-destructive cursor-pointer"
                  onClick={() => onChange(rows.filter((i) => i.localId !== row.localId))}
                  aria-label="Remove installment row"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <Input
                value={row.title}
                onChange={(e) => updateRow(row.localId, { title: e.target.value })}
                placeholder="e.g. Advance 40%"
              />
              <Input
                type="number"
                min="1"
                step="0.01"
                value={row.amount}
                onChange={(e) => updateRow(row.localId, { amount: e.target.value })}
                placeholder="e.g. 20000"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <Select
                value={row.triggerType}
                onValueChange={(v) =>
                  updateRow(row.localId, { triggerType: v as InstallmentTrigger })
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Trigger type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="DATE">Scheduled Date</SelectItem>
                  <SelectItem value="MILESTONE">Manual Milestone</SelectItem>
                </SelectContent>
              </Select>

              {row.triggerType === "DATE" && (
                <FlatDatePicker
                  date={row.dueDate}
                  onChange={(d) => updateRow(row.localId, { dueDate: d })}
                  placeholder="Due date"
                />
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between pt-1 text-xs">
        <span className="text-muted-foreground">
          Scheduled Total:{" "}
          <strong className="font-mono text-foreground">
            {formatCurrency(scheduledTotal, currency)}
          </strong>
        </span>
        <Badge
          variant="outline"
          className={cn(
            "text-[10px] font-mono",
            diff === 0 && targetAmount > 0
              ? "bg-emerald-500/15 text-emerald-600 border-emerald-500/30"
              : "bg-amber-500/15 text-amber-600 border-amber-500/30"
          )}
        >
          {diff === 0 && targetAmount > 0
            ? "Matches Service Total"
            : `Diff: ${formatCurrency(diff, currency)}`}
        </Badge>
      </div>
    </div>
  );
}
