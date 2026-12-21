"use client";

import { useMemo, useState } from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import type { LeadStage } from "@prisma/client";
import {
  Building2,
  GripVertical,
  Mail,
  Phone,
  Plus,
  Search,
  TrendingUp,
} from "lucide-react";
import { toast } from "sonner";
import { listLeads, updateLeadStage, type SerializedLead } from "@/app/actions/leads";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeroBanner } from "@/components/ui/page-banner";
import { SearchClearButton } from "@/components/ui/search-clear-button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatCurrency } from "@/lib/format";
import { LeadDetailDialog } from "./lead-detail-dialog";
import { LEAD_STAGES, LeadFormSheet } from "./lead-form-sheet";

interface LeadsViewProps {
  initialLeads: SerializedLead[];
}

function summarizeCurrencies(list: SerializedLead[]): string {
  let bdt = 0;
  let usd = 0;
  for (const item of list) {
    if (item.currency === "USD") usd += item.estimatedValue;
    else bdt += item.estimatedValue;
  }
  const parts: string[] = [];
  if (bdt > 0) parts.push(formatCurrency(bdt, "BDT"));
  if (usd > 0) parts.push(formatCurrency(usd, "USD"));
  return parts.join(" · ");
}

export function LeadsView({ initialLeads }: LeadsViewProps) {
  const [leads, setLeads] = useState<SerializedLead[]>(initialLeads);
  const [search, setSearch] = useState("");
  const [mobileStageFilter, setMobileStageFilter] = useState<"ALL" | LeadStage>("ALL");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [detailLead, setDetailLead] = useState<SerializedLead | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
  );

  const filteredLeads = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return leads;
    return leads.filter(
      (l) =>
        l.title.toLowerCase().includes(q) ||
        l.companyName.toLowerCase().includes(q) ||
        (l.contactPerson ?? "").toLowerCase().includes(q) ||
        (l.source ?? "").toLowerCase().includes(q)
    );
  }, [leads, search]);

  const pipelineStats = useMemo(() => {
    const active = leads.filter((l) => l.stage !== "LOST");
    const won = leads.filter((l) => l.stage === "WON");
    return {
      totalLabel: summarizeCurrencies(active) || formatCurrency(0, "BDT"),
      wonCount: won.length,
    };
  }, [leads]);

  const activeLead = activeId ? leads.find((l) => l.id === activeId) ?? null : null;

  async function refreshLeads() {
    const res = await listLeads();
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    setLeads(res.data);
  }

  async function moveLeadStage(leadId: string, newStage: LeadStage) {
    const target = leads.find((l) => l.id === leadId);
    if (!target || target.stage === newStage) return;

    const previous = leads;
    setLeads((prev) =>
      prev.map((l) => (l.id === leadId ? { ...l, stage: newStage } : l))
    );

    const res = await updateLeadStage(leadId, newStage);
    if (!res.ok) {
      setLeads(previous);
      toast.error(res.error);
      return;
    }

    const label = LEAD_STAGES.find((s) => s.id === newStage)?.label ?? newStage;
    toast.success(`Moved to ${label}`);
  }

  function handleDragEnd(e: DragEndEvent) {
    setActiveId(null);
    const leadId = String(e.active.id);
    const overId = e.over?.id ? (String(e.over.id) as LeadStage) : undefined;
    if (!overId) return;
    void moveLeadStage(leadId, overId);
  }

  return (
    <div className="space-y-4">
      <PageHeroBanner
        icon={<TrendingUp className="h-5 w-5" />}
        title="Leads Pipeline"
        badge={
          <Badge variant="outline" className="gap-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20 text-[11px] font-medium px-2.5 py-0.5">
            <TrendingUp className="h-3 w-3" /> {pipelineStats.wonCount} won
          </Badge>
        }
        description="Drag leads across stages. Changes persist instantly."
        actions={
          <>
            <div className="rounded-xl border border-primary/20 bg-primary/[0.06] px-3 py-1.5 text-xs">
              <span className="text-muted-foreground mr-1.5">Pipeline value</span>
              <span className="font-semibold font-mono tabular-nums text-primary">{pipelineStats.totalLabel}</span>
            </div>
            <Button
              onClick={() => setSheetOpen(true)}
              className="gradient-primary text-primary-foreground shadow-elegant hover:opacity-95 transition-all h-10 px-4 rounded-xl font-semibold cursor-pointer"
            >
              <Plus className="h-4 w-4 mr-1.5" /> New lead
            </Button>
          </>
        }
      />

      {/* Search & Mobile Stage Selector */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search leads by title, company, or source..."
            className="h-10 rounded-xl pl-9 pr-9 bg-card/70 border-border/60 shadow-sm"
          />
            {search && <SearchClearButton onClick={() => setSearch("")} />}
        </div>
        <div className="md:hidden">
          <Select
            value={mobileStageFilter}
            onValueChange={(v) => setMobileStageFilter(v as "ALL" | LeadStage)}
          >
            <SelectTrigger className="cursor-pointer">
              <SelectValue placeholder="Filter by stage" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Stages ({filteredLeads.length})</SelectItem>
              {LEAD_STAGES.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.label} ({filteredLeads.filter((l) => l.stage === s.id).length})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Desktop Kanban Board */}
      <div className="hidden md:block">
        <DndContext
          sensors={sensors}
          onDragStart={(e: DragStartEvent) => setActiveId(String(e.active.id))}
          onDragEnd={handleDragEnd}
          onDragCancel={() => setActiveId(null)}
        >
          <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
            {LEAD_STAGES.map((stage) => (
              <StageColumn
                key={stage.id}
                stage={stage}
                leads={filteredLeads.filter((l) => l.stage === stage.id)}
                onOpen={setDetailLead}
              />
            ))}
          </div>
          <DragOverlay>
            {activeLead ? <LeadKanbanCard lead={activeLead} dragging /> : null}
          </DragOverlay>
        </DndContext>
      </div>

      {/* Mobile Stacked List View */}
      <div className="md:hidden space-y-3">
        {filteredLeads
          .filter((l) => mobileStageFilter === "ALL" || l.stage === mobileStageFilter)
          .map((lead) => (
            <Card
              key={lead.id}
              className="group overflow-hidden transition-all duration-300 bg-card/65 border border-border/50"
            >
              <CardContent className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-sm truncate">{lead.title}</div>
                    <div className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                      <Building2 className="h-3 w-3 shrink-0" /> {lead.companyName}
                    </div>
                  </div>
                  <Badge variant="outline" className="text-xs font-mono shrink-0">
                    {formatCurrency(lead.estimatedValue, lead.currency)}
                  </Badge>
                </div>

                <div className="flex items-center gap-2">
                  <Select
                    value={lead.stage}
                    onValueChange={(v) => void moveLeadStage(lead.id, v as LeadStage)}
                  >
                    <SelectTrigger className="h-8 text-xs flex-1 cursor-pointer">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {LEAD_STAGES.map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setDetailLead(lead)}
                    className="h-8 text-xs cursor-pointer"
                  >
                    Details
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
      </div>

      <LeadFormSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        onCreated={refreshLeads}
      />

      <LeadDetailDialog
        lead={detailLead}
        onClose={() => setDetailLead(null)}
        onChanged={refreshLeads}
      />
    </div>
  );
}

function StageColumn({
  stage,
  leads,
  onOpen,
}: {
  stage: { id: LeadStage; label: string; tone: string };
  leads: SerializedLead[];
  onOpen: (lead: SerializedLead) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: stage.id });
  const currencySummary = summarizeCurrencies(leads);

  return (
    <div
      ref={setNodeRef}
      className={`rounded-2xl border border-primary/12 bg-card/70 cnit-glow-surface p-3 transition-colors ${
        isOver ? "bg-accent/40 ring-2 ring-primary/40" : ""
      }`}
    >
      <div className={`flex items-start justify-between gap-2 border-l-4 pl-2 mb-3 ${stage.tone}`}>
        <div className="min-w-0">
          <div className="text-sm font-semibold truncate">{stage.label}</div>
          <div className="text-xs text-muted-foreground">
            {leads.length} lead{leads.length === 1 ? "" : "s"}
          </div>
        </div>
        {currencySummary && (
          <div className="text-[11px] font-mono font-medium text-muted-foreground text-right shrink-0">
            {currencySummary}
          </div>
        )}
      </div>

      <div className="space-y-2 min-h-[110px] max-h-[calc(100vh-300px)] overflow-y-auto pr-1">
        {leads.map((l) => (
          <LeadKanbanCard key={l.id} lead={l} onOpen={onOpen} />
        ))}
      </div>
    </div>
  );
}

function LeadKanbanCard({
  lead,
  dragging,
  onOpen,
}: {
  lead: SerializedLead;
  dragging?: boolean;
  onOpen?: (lead: SerializedLead) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: lead.id,
  });
  const style = transform
    ? { transform: `translate(${transform.x}px, ${transform.y}px)` }
    : undefined;

  return (
    <Card
      ref={setNodeRef}
      style={style}
      className={`cursor-grab active:cursor-grabbing bg-card/65 border-border/50 shadow-sm hover:shadow-md transition-all ${
        isDragging ? "opacity-50" : ""
      } ${dragging ? "rotate-2 shadow-elegant" : ""}`}
      {...attributes}
      {...listeners}
      onDoubleClick={() => onOpen?.(lead)}
    >
      <CardContent className="p-3 space-y-2">
        <div className="flex items-start gap-2">
          <GripVertical className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
          <div className="flex-1 min-w-0">
            <div className="font-medium text-sm leading-tight line-clamp-2">{lead.title}</div>
            <div className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5 truncate">
              <Building2 className="h-3 w-3 shrink-0" /> {lead.companyName}
            </div>
          </div>
          {onOpen && (
            <Button
              type="button"
              variant="link"
              size="sm"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onOpen(lead);
              }}
              className="h-auto p-0 text-[10px] font-semibold cursor-pointer shrink-0"
            >
              Open
            </Button>
          )}
        </div>

        <div className="flex items-center justify-between gap-1">
          <Badge variant="outline" className="text-[11px] font-mono">
            {formatCurrency(lead.estimatedValue, lead.currency)}
          </Badge>
          {lead.source && (
            <span className="text-[10px] text-muted-foreground truncate">{lead.source}</span>
          )}
        </div>

        {(lead.email || lead.phone) && (
          <div className="flex flex-col gap-0.5 text-[10px] text-muted-foreground border-t border-border/40 pt-1.5">
            {lead.email && (
              <span className="flex items-center gap-1 truncate">
                <Mail className="h-2.5 w-2.5 shrink-0" /> {lead.email}
              </span>
            )}
            {lead.phone && (
              <span className="flex items-center gap-1 truncate">
                <Phone className="h-2.5 w-2.5 shrink-0" /> {lead.phone}
              </span>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
