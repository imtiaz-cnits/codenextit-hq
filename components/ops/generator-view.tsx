"use client";

import * as React from "react";
import {
  Clock,
  Fuel,
  Play,
  Plus,
  RefreshCw,
  Trash2,
  Wrench,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeroBanner } from "@/components/ui/page-banner";
import {
  deleteMaintenanceLog,
  deleteRefuelingLog,
  deleteRunLog,
  getGeneratorDashboard,
  type GeneratorDashboardData,
  type GeneratorDto,
  type GeneratorMaintenanceLogDto,
  type GeneratorRefuelingLogDto,
  type GeneratorRunLogDto,
} from "@/app/actions/generator";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  GeneratorDetailViewDialog,
  GeneratorFormSheet,
  MaintenanceDialog,
  ManualRunSheet,
  RefuelingDialog,
  type GeneratorViewItem,
} from "./generator-dialogs";
import { GeneratorLogsTabs } from "./generator-logs-tabs";
import { GeneratorRunPanel } from "./generator-run-panel";

interface GeneratorViewProps {
  initialData: GeneratorDashboardData;
}

type PendingDelete =
  | { kind: "run"; item: GeneratorRunLogDto }
  | { kind: "refueling"; item: GeneratorRefuelingLogDto }
  | { kind: "maintenance"; item: GeneratorMaintenanceLogDto };

export function GeneratorView({ initialData }: GeneratorViewProps) {
  const [data, setData] = React.useState<GeneratorDashboardData>(initialData);
  const [rangeStart, setRangeStart] = React.useState<string>(initialData.rangeStart ?? "");
  const [rangeEnd, setRangeEnd] = React.useState<string>(initialData.rangeEnd ?? "");
  const [isRefreshing, setIsRefreshing] = React.useState(false);

  const [startRunOpen, setStartRunOpen] = React.useState(false);
  const [genSheetOpen, setGenSheetOpen] = React.useState(false);
  const [editingGen, setEditingGen] = React.useState<GeneratorDto | null>(null);

  const [manualRunOpen, setManualRunOpen] = React.useState(false);
  const [editingRun, setEditingRun] = React.useState<GeneratorRunLogDto | null>(null);

  const [refuelOpen, setRefuelOpen] = React.useState(false);
  const [maintOpen, setMaintOpen] = React.useState(false);

  const [viewItem, setViewItem] = React.useState<GeneratorViewItem | null>(null);
  const [pendingDelete, setPendingDelete] = React.useState<PendingDelete | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  const selectedGenerator = React.useMemo(
    () => data.generators.find((g) => g.id === data.selectedGeneratorId) ?? null,
    [data.generators, data.selectedGeneratorId]
  );

  const refreshDashboard = React.useCallback(
    async (overrides?: {
      generatorId?: string | null;
      start?: string;
      end?: string;
    }) => {
      setIsRefreshing(true);
      try {
        const res = await getGeneratorDashboard({
          generatorId:
            overrides && "generatorId" in overrides
              ? overrides.generatorId
              : data.selectedGeneratorId,
          rangeStart:
            overrides && "start" in overrides
              ? overrides.start || null
              : rangeStart || null,
          rangeEnd:
            overrides && "end" in overrides ? overrides.end || null : rangeEnd || null,
        });
        if (!res.ok) {
          toast.error(res.error);
          return;
        }
        setData(res.data);
      } finally {
        setIsRefreshing(false);
      }
    },
    [data.selectedGeneratorId, rangeStart, rangeEnd]
  );

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      const res =
        pendingDelete.kind === "run"
          ? await deleteRunLog(pendingDelete.item.id)
          : pendingDelete.kind === "refueling"
            ? await deleteRefuelingLog(pendingDelete.item.id)
            : await deleteMaintenanceLog(pendingDelete.item.id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Record deleted");
      setPendingDelete(null);
      await refreshDashboard();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4 animate-fade-in">
      <PageHeroBanner
        icon={<Zap className="h-5 w-5" />}
        title="Generator Log System"
        description="Track grid outage runtimes, operator signatures, and petrol/mobil purchases."
        actions={
          selectedGenerator ? (
            <>
              {data.generators.length > 1 && (
                <Select
                  value={selectedGenerator.id}
                  onValueChange={(id) => void refreshDashboard({ generatorId: id })}
                >
                  <SelectTrigger className="h-10 min-w-[180px] rounded-xl bg-background/80 cursor-pointer">
                    <SelectValue placeholder="Select generator" />
                  </SelectTrigger>
                  <SelectContent>
                    {data.generators.map((g) => (
                      <SelectItem key={g.id} value={g.id}>
                        {g.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              {!data.activeRun && (
                <Button
                  type="button"
                  onClick={() => setStartRunOpen(true)}
                  className="gap-1.5 gradient-primary text-primary-foreground shadow-elegant hover:opacity-95 h-10 px-4 rounded-xl font-semibold cursor-pointer"
                >
                  <Play className="h-4 w-4 fill-current" /> Start Run
                </Button>
              )}

              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setEditingRun(null);
                  setManualRunOpen(true);
                }}
                className="gap-1.5 h-10 px-3.5 rounded-xl bg-background/70 cursor-pointer"
              >
                <Clock className="h-4 w-4" /> Manual Run
              </Button>

              <Button
                type="button"
                variant="outline"
                onClick={() => setRefuelOpen(true)}
                className="gap-1.5 h-10 px-3.5 rounded-xl bg-background/70 cursor-pointer"
              >
                <Fuel className="h-4 w-4" /> Log Refueling
              </Button>

              <Button
                type="button"
                variant="outline"
                onClick={() => setMaintOpen(true)}
                className="gap-1.5 h-10 px-3.5 rounded-xl bg-background/70 cursor-pointer"
              >
                <Wrench className="h-4 w-4" /> Log Service
              </Button>

              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => void refreshDashboard()}
                disabled={isRefreshing}
                className="h-10 w-10 rounded-xl cursor-pointer"
                title="Refresh logs"
              >
                <RefreshCw className={cn("h-4 w-4", isRefreshing && "animate-spin")} />
              </Button>
            </>
          ) : undefined
        }
      />

      {/* Live Active Run Banner + Start/Stop Dialogs + 30s Polling */}
      <GeneratorRunPanel
        selectedGenerator={selectedGenerator}
        activeRun={data.activeRun}
        staffNames={data.staffNames}
        currentUserName={data.currentUserName}
        startDialogOpen={startRunOpen}
        onStartDialogOpenChange={setStartRunOpen}
        onRefresh={() => void refreshDashboard()}
      />

      {selectedGenerator ? (
        <GeneratorLogsTabs
          generators={data.generators}
          selectedGenerator={selectedGenerator}
          activeRun={data.activeRun}
          runLogs={data.runLogs}
          refuelingLogs={data.refuelingLogs}
          maintenanceLogs={data.maintenanceLogs}
          rangeStart={rangeStart}
          rangeEnd={rangeEnd}
          onRangeChange={(start, end) => {
            setRangeStart(start);
            setRangeEnd(end);
            void refreshDashboard({ start, end });
          }}
          onSelectGenerator={(id) => void refreshDashboard({ generatorId: id })}
          onAddGenerator={() => {
            setEditingGen(null);
            setGenSheetOpen(true);
          }}
          onEditGenerator={(gen) => {
            setEditingGen(gen);
            setGenSheetOpen(true);
          }}
          onViewItem={setViewItem}
          onEditRun={(run) => {
            setEditingRun(run);
            setManualRunOpen(true);
          }}
          onDeleteRun={(item) => setPendingDelete({ kind: "run", item })}
          onDeleteRefueling={(item) => setPendingDelete({ kind: "refueling", item })}
          onDeleteMaintenance={(item) => setPendingDelete({ kind: "maintenance", item })}
        />
      ) : (
        <Card className="border-dashed border-2 py-12 flex flex-col items-center justify-center text-center bg-card/45">
          <div className="p-4 bg-muted/60 rounded-full mb-4">
            <Zap className="h-10 w-10 text-muted-foreground opacity-60" />
          </div>
          <h3 className="font-semibold text-lg">No Generators Registered</h3>
          <p className="text-muted-foreground text-sm max-w-sm mt-1 mb-6">
            Register your office or server room generator unit to start tracking
            runtimes and fuel purchases.
          </p>
          <Button
            type="button"
            onClick={() => {
              setEditingGen(null);
              setGenSheetOpen(true);
            }}
            className="cursor-pointer"
          >
            <Plus className="h-4 w-4 mr-1.5" /> Register Generator
          </Button>
        </Card>
      )}

      {/* Drawers & Compact Modals */}
      <GeneratorFormSheet
        open={genSheetOpen}
        onOpenChange={setGenSheetOpen}
        editing={editingGen}
        onSaved={(id) => void refreshDashboard({ generatorId: id })}
      />

      {selectedGenerator && (
        <>
          <ManualRunSheet
            open={manualRunOpen}
            onOpenChange={setManualRunOpen}
            generatorId={selectedGenerator.id}
            editing={editingRun}
            currentUserName={data.currentUserName}
            onSaved={() => void refreshDashboard()}
          />

          <RefuelingDialog
            open={refuelOpen}
            onOpenChange={setRefuelOpen}
            generatorId={selectedGenerator.id}
            defaultFuelType={selectedGenerator.fuelType}
            onSaved={() => void refreshDashboard()}
          />

          <MaintenanceDialog
            open={maintOpen}
            onOpenChange={setMaintOpen}
            generatorId={selectedGenerator.id}
            currentHours={selectedGenerator.currentHours}
            onSaved={() => void refreshDashboard()}
          />
        </>
      )}

      <GeneratorDetailViewDialog
        item={viewItem}
        generatorName={selectedGenerator?.name ?? "Generator"}
        onClose={() => setViewItem(null)}
      />

      {/* Delete Confirmation AlertDialog */}
      <AlertDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null);
        }}
      >
        <AlertDialogContent className="max-w-[420px] bg-card/95 border border-border/60 rounded-3xl shadow-xl backdrop-blur-md p-5">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-destructive">
              <Trash2 className="h-5 w-5 text-destructive" /> Delete this record?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-sm leading-relaxed mt-2 text-muted-foreground">
              {pendingDelete?.kind === "run"
                ? `This will permanently remove the run log from ${formatDate(
                    pendingDelete.item.date
                  )} (${pendingDelete.item.onTime}) and adjust generator meter hours.`
                : pendingDelete?.kind === "refueling"
                  ? `This will permanently remove the ${pendingDelete.item.litersAdded}L ${pendingDelete.item.itemType} refueling entry.`
                  : pendingDelete?.kind === "maintenance"
                    ? `This will permanently remove the "${pendingDelete.item.serviceType}" maintenance record.`
                    : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="mt-4 gap-2">
            <AlertDialogCancel disabled={deleting} className="rounded-xl cursor-pointer">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDelete}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90 rounded-xl cursor-pointer"
            >
              {deleting ? "Deleting..." : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
