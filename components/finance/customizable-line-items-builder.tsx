"use client";

import { useState } from "react";
import { Columns3, Plus, Sparkles, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface CustomColumnDef {
  id: string;
  label: string;
  placeholder: string;
}

export interface LineItemsColumnConfig {
  showSl: boolean;
  showType: boolean;
  showQty: boolean;
  showNote: boolean;
  customColumns: CustomColumnDef[];
}

export interface CustomizableLineItem {
  localId: string;
  description: string;
  typeOrUnit: string;
  quantity: string;
  unitPrice: string;
  note: string;
  customValues: Record<string, string>;
}

export interface LineItemSuggestionOption {
  description: string;
  unitPrice: number;
  currency: string;
  source?: string;
}

export const DEFAULT_LINE_ITEM_COLUMNS: LineItemsColumnConfig = {
  showSl: false,
  showType: false,
  showQty: true,
  showNote: false,
  customColumns: [],
};

export function makeCustomizableLineItem(idx: number): CustomizableLineItem {
  return {
    localId: `item-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    description: "",
    typeOrUnit: "",
    quantity: "1",
    unitPrice: "",
    note: "",
    customValues: {},
  };
}

/**
 * Serializes customizable line items into DB-safe { description, quantity, unitPrice } rows
 * without requiring any database schema migration.
 */
export function serializeCustomLineItems(
  items: CustomizableLineItem[],
  columns: LineItemsColumnConfig
): Array<{ description: string; quantity: number; unitPrice: number }> {
  return items
    .map((it) => {
      const baseDesc = it.description.trim();
      if (!baseDesc) return null;

      const metaParts: string[] = [];
      if (columns.showType && it.typeOrUnit.trim()) {
        metaParts.push(it.typeOrUnit.trim());
      }
      if (columns.showNote && it.note.trim()) {
        metaParts.push(it.note.trim());
      }
      for (const col of columns.customColumns) {
        const val = (it.customValues[col.id] ?? "").trim();
        if (val) {
          metaParts.push(`${col.label}: ${val}`);
        }
      }

      const fullDesc =
        metaParts.length > 0 ? `${baseDesc} (${metaParts.join(" · ")})` : baseDesc;

      const qty = columns.showQty
        ? Number(it.quantity) > 0
          ? Number(it.quantity)
          : 1
        : 1;
      const unitPrice = Math.max(0, Number(it.unitPrice) || 0);

      return {
        description: fullDesc.slice(0, 255),
        quantity: qty,
        unitPrice,
      };
    })
    .filter(
      (row): row is { description: string; quantity: number; unitPrice: number } =>
        row !== null
    );
}

interface CustomizableLineItemsBuilderProps {
  items: CustomizableLineItem[];
  columns: LineItemsColumnConfig;
  currency: string;
  descriptionPlaceholder?: string;
  suggestions?: LineItemSuggestionOption[];
  onItemsChange: (next: CustomizableLineItem[]) => void;
  onColumnsChange: (next: LineItemsColumnConfig) => void;
}

export function CustomizableLineItemsBuilder({
  items,
  columns,
  currency,
  descriptionPlaceholder = "e.g. School Management System / Monthly Maintenance",
  suggestions = [],
  onItemsChange,
  onColumnsChange,
}: CustomizableLineItemsBuilderProps) {
  const [focusedItemId, setFocusedItemId] = useState<string | null>(null);
  const [addColOpen, setAddColOpen] = useState(false);
  const [newColLabel, setNewColLabel] = useState("");
  const [newColPlaceholder, setNewColPlaceholder] = useState("");
  const [showPreview, setShowPreview] = useState(false);

  const activeColCount =
    2 + // Item + Price always present
    (columns.showSl ? 1 : 0) +
    (columns.showType ? 1 : 0) +
    (columns.showQty ? 1 : 0) +
    (columns.showNote ? 1 : 0) +
    columns.customColumns.length;

  const updateItem = (
    localId: string,
    patch: Partial<Omit<CustomizableLineItem, "localId">>
  ) => {
    onItemsChange(
      items.map((it) => (it.localId === localId ? { ...it, ...patch } : it))
    );
  };

  const updateCustomVal = (localId: string, colId: string, value: string) => {
    onItemsChange(
      items.map((it) =>
        it.localId === localId
          ? { ...it, customValues: { ...it.customValues, [colId]: value } }
          : it
      )
    );
  };

  const handleAddCustomColumn = () => {
    const label = newColLabel.trim();
    if (!label) return;
    const id = `col-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    onColumnsChange({
      ...columns,
      customColumns: [
        ...columns.customColumns,
        {
          id,
          label,
          placeholder: newColPlaceholder.trim() || `Enter ${label.toLowerCase()}`,
        },
      ],
    });
    setNewColLabel("");
    setNewColPlaceholder("");
    setAddColOpen(false);
  };

  const handleRemoveCustomColumn = (colId: string) => {
    onColumnsChange({
      ...columns,
      customColumns: columns.customColumns.filter((c) => c.id !== colId),
    });
  };

  const applyPreset = (preset: "2col" | "3col" | "4col" | "5col") => {
    if (preset === "2col") {
      onColumnsChange({ ...columns, showSl: false, showType: false, showQty: false, showNote: false });
    } else if (preset === "3col") {
      onColumnsChange({ ...columns, showSl: false, showType: false, showQty: true, showNote: false });
    } else if (preset === "4col") {
      onColumnsChange({ ...columns, showSl: true, showType: true, showQty: false, showNote: false });
    } else {
      onColumnsChange({ ...columns, showSl: true, showType: true, showQty: true, showNote: false });
    }
  };

  const togglePill = (active: boolean) =>
    cn(
      "inline-flex h-7 items-center gap-1 rounded-lg border px-2 text-[11px] font-medium transition-all cursor-pointer",
      active
        ? "border-primary/40 bg-primary/12 text-primary"
        : "border-border/60 bg-background/70 text-muted-foreground hover:text-foreground hover:bg-muted/50"
    );

  return (
    <div className="space-y-2.5">
      {/* Dynamic Column Builder Toolbar */}
      <div className="rounded-xl border border-border/55 bg-muted/20 p-2.5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
            <Columns3 className="h-3.5 w-3.5 text-primary" />
            Table Columns ({activeColCount})
          </span>
          <div className="flex flex-wrap items-center gap-1">
            {(["2col", "3col", "4col", "5col"] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => applyPreset(p)}
                className="rounded-md border border-border/60 bg-background/80 px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground hover:border-primary/40 hover:text-primary cursor-pointer transition-colors"
              >
                {p.replace("col", " Col")}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setShowPreview((v) => !v)}
              className={cn(
                "rounded-md border px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer transition-colors",
                showPreview
                  ? "border-primary/40 bg-primary/10 text-primary"
                  : "border-border/60 bg-background/80 text-muted-foreground hover:text-foreground"
              )}
            >
              {showPreview ? "Hide Table" : "Preview Table"}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onColumnsChange({ ...columns, showSl: !columns.showSl })}
            className={togglePill(columns.showSl)}
          >
            SL
          </button>
          <button
            type="button"
            onClick={() => onColumnsChange({ ...columns, showType: !columns.showType })}
            className={togglePill(columns.showType)}
          >
            Type / Unit
          </button>
          <button
            type="button"
            onClick={() => onColumnsChange({ ...columns, showQty: !columns.showQty })}
            className={togglePill(columns.showQty)}
          >
            QTY
          </button>
          <button
            type="button"
            onClick={() => onColumnsChange({ ...columns, showNote: !columns.showNote })}
            className={togglePill(columns.showNote)}
          >
            Note
          </button>

          {columns.customColumns.map((col) => (
            <span
              key={col.id}
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-primary/40 bg-primary/12 pl-2 pr-1 text-[11px] font-medium text-primary"
            >
              <span>{col.label}</span>
              <button
                type="button"
                onClick={() => handleRemoveCustomColumn(col.id)}
                title={`Remove ${col.label} column`}
                className="rounded p-0.5 hover:bg-primary/20 cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}

          <Popover open={addColOpen} onOpenChange={setAddColOpen}>
            <PopoverTrigger asChild>
              <button
                type="button"
                className="inline-flex h-7 items-center gap-1 rounded-lg border border-dashed border-primary/50 bg-primary/[0.06] px-2 text-[11px] font-semibold text-primary hover:bg-primary/15 cursor-pointer"
              >
                <Plus className="h-3 w-3" /> Column
              </button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-[250px] rounded-2xl p-3 space-y-2.5">
              <div>
                <p className="text-xs font-semibold">Add Custom Column</p>
                <p className="text-[11px] text-muted-foreground">
                  e.g. Duration, Period, Specs, Warranty
                </p>
              </div>
              <div className="space-y-1.5">
                <Label className="text-[11px]">Column Heading *</Label>
                <Input
                  value={newColLabel}
                  onChange={(e) => setNewColLabel(e.target.value)}
                  placeholder="e.g. Duration"
                  className="h-8 rounded-lg text-xs"
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddCustomColumn();
                    }
                  }}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-[11px]">Placeholder (Optional)</Label>
                <Input
                  value={newColPlaceholder}
                  onChange={(e) => setNewColPlaceholder(e.target.value)}
                  placeholder="e.g. 1 Year / 6 Months"
                  className="h-8 rounded-lg text-xs"
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddCustomColumn();
                    }
                  }}
                />
              </div>
              <Button
                type="button"
                size="sm"
                onClick={handleAddCustomColumn}
                className="w-full h-8 rounded-lg text-xs cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5 mr-1" /> Add Column
              </Button>
            </PopoverContent>
          </Popover>
        </div>
      </div>

      {/* Live Optional Table Preview */}
      {showPreview && (
        <div className="rounded-xl border border-border/50 bg-background overflow-x-auto">
          <Table>
            <TableHeader className="bg-muted/35">
              <TableRow>
                {columns.showSl && <TableHead className="text-[10px] w-10">SL</TableHead>}
                <TableHead className="text-[10px]">Item Description</TableHead>
                {columns.showType && <TableHead className="text-[10px]">Type / Unit</TableHead>}
                {columns.customColumns.map((col) => (
                  <TableHead key={col.id} className="text-[10px]">
                    {col.label}
                  </TableHead>
                ))}
                {columns.showQty && <TableHead className="text-[10px] text-right">QTY</TableHead>}
                <TableHead className="text-[10px] text-right">
                  {columns.showQty ? "Amount" : "Price"}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((it, idx) => {
                const qty = columns.showQty ? Math.max(0, Number(it.quantity) || 0) : 1;
                const price = Math.max(0, Number(it.unitPrice) || 0);
                return (
                  <TableRow key={it.localId}>
                    {columns.showSl && (
                      <TableCell className="text-[11px] font-mono">
                        {String(idx + 1).padStart(2, "0")}
                      </TableCell>
                    )}
                    <TableCell className="text-[11px]">
                      <div className="font-medium">{it.description || "—"}</div>
                      {columns.showNote && it.note && (
                        <div className="text-[10px] text-muted-foreground">{it.note}</div>
                      )}
                    </TableCell>
                    {columns.showType && (
                      <TableCell className="text-[11px]">{it.typeOrUnit || "—"}</TableCell>
                    )}
                    {columns.customColumns.map((col) => (
                      <TableCell key={col.id} className="text-[11px]">
                        {it.customValues[col.id] || "—"}
                      </TableCell>
                    ))}
                    {columns.showQty && (
                      <TableCell className="text-[11px] font-mono text-right">
                        {it.quantity || "1"}
                      </TableCell>
                    )}
                    <TableCell className="text-[11px] font-mono font-semibold text-right whitespace-nowrap">
                      {formatCurrency(qty * price, currency)}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Editable Row Cards (Always 1 or 2 wide columns per line — clean & readable) */}
      <div className="space-y-2.5">
        {items.map((item, idx) => {
          const query = item.description.trim().toLowerCase();
          const matches =
            focusedItemId === item.localId && suggestions.length > 0
              ? suggestions
                  .filter((s) => !query || s.description.toLowerCase().includes(query))
                  .slice(0, 6)
              : [];
          const rowQty = columns.showQty ? Number(item.quantity) || 0 : 1;
          const rowTotal = rowQty * (Number(item.unitPrice) || 0);

          return (
            <div
              key={item.localId}
              className="rounded-xl border border-border/55 bg-background/85 p-3 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {columns.showSl && (
                    <span className="rounded-md bg-primary/10 px-1.5 py-0.5 font-mono text-[10.5px] font-bold text-primary">
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                  )}
                  <span className="text-[11px] font-medium text-muted-foreground">
                    Item #{idx + 1}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono tabular-nums text-[11px] font-semibold text-foreground">
                    {formatCurrency(rowTotal, currency)}
                  </span>
                  {items.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 text-destructive cursor-pointer"
                      onClick={() =>
                        onItemsChange(items.filter((x) => x.localId !== item.localId))
                      }
                      aria-label="Remove item"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </div>

              {/* Description with optional DB suggestions */}
              <div className="relative space-y-1">
                <Label className="text-[11px]">Item / Service Description *</Label>
                <Input
                  required
                  value={item.description}
                  onFocus={() => setFocusedItemId(item.localId)}
                  onBlur={() => {
                    window.setTimeout(() => {
                      setFocusedItemId((cur) => (cur === item.localId ? null : cur));
                    }, 120);
                  }}
                  onChange={(e) => updateItem(item.localId, { description: e.target.value })}
                  placeholder={descriptionPlaceholder}
                  autoComplete="off"
                />
                {matches.length > 0 && (
                  <div className="absolute left-0 right-0 top-full z-20 mt-1 rounded-xl border border-border bg-popover p-1 shadow-lg max-h-48 overflow-y-auto">
                    <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                      <Sparkles className="h-3 w-3 text-primary" /> Suggestions from database
                    </div>
                    {matches.map((s) => (
                      <button
                        key={`${s.source ?? "db"}-${s.description}`}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          updateItem(item.localId, {
                            description: s.description,
                            unitPrice: String(s.unitPrice),
                          });
                          setFocusedItemId(null);
                        }}
                        className="w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-accent hover:text-accent-foreground transition-colors cursor-pointer"
                      >
                        <span className="truncate font-medium">{s.description}</span>
                        <span className="shrink-0 font-mono tabular-nums text-[11px] text-muted-foreground">
                          {formatCurrency(s.unitPrice, s.currency)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Dynamic Columns Grid (2 wide columns per row) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {columns.showType && (
                  <div className="space-y-1">
                    <Label className="text-[11px]">Type / Unit</Label>
                    <Input
                      value={item.typeOrUnit}
                      onChange={(e) => updateItem(item.localId, { typeOrUnit: e.target.value })}
                      placeholder="e.g. Monthly / Domain / PCS"
                    />
                  </div>
                )}

                {columns.showQty && (
                  <div className="space-y-1">
                    <Label className="text-[11px]">QTY *</Label>
                    <Input
                      type="number"
                      min="0.01"
                      step="0.01"
                      required
                      value={item.quantity}
                      onChange={(e) => updateItem(item.localId, { quantity: e.target.value })}
                      placeholder="e.g. 1"
                    />
                  </div>
                )}

                <div className={cn("space-y-1", !columns.showQty && !columns.showType && "sm:col-span-2")}>
                  <Label className="text-[11px]">
                    {columns.showQty ? `Unit Price (${currency}) *` : `Price (${currency}) *`}
                  </Label>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={item.unitPrice}
                    onChange={(e) => updateItem(item.localId, { unitPrice: e.target.value })}
                    placeholder={columns.showQty ? `Unit price (${currency})` : `Amount (${currency})`}
                  />
                </div>

                {columns.customColumns.map((col) => (
                  <div key={col.id} className="space-y-1">
                    <Label className="text-[11px]">{col.label}</Label>
                    <Input
                      value={item.customValues[col.id] ?? ""}
                      onChange={(e) => updateCustomVal(item.localId, col.id, e.target.value)}
                      placeholder={col.placeholder}
                    />
                  </div>
                ))}

                {columns.showNote && (
                  <div className="space-y-1 sm:col-span-2">
                    <Label className="text-[11px]">Short Note / Details</Label>
                    <Input
                      value={item.note}
                      onChange={(e) => updateItem(item.localId, { note: e.target.value })}
                      placeholder="e.g. Includes backup, SSL, and 24/7 monitoring"
                    />
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
