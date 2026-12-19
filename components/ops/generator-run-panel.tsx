"use client";

import * as React from "react";
import { AlertTriangle, Clock, Play, Square } from "lucide-react";
import { toast } from "sonner";
import {
  startGeneratorRun,
  stopGeneratorRun,
  type GeneratorDto,
  type GeneratorRunLogDto,
} from "@/app/actions/generator";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

interface GeneratorRunPanelProps {
  selectedGenerator: GeneratorDto | null;
  activeRun: GeneratorRunLogDto | null;
  staffNames: string[];
  currentUserName: string;
  startDialogOpen: boolean;
  onStartDialogOpenChange: (open: boolean) => void;
  onRefresh: () => void;
}

function formatElapsedClock(startedAtIso: string, nowMs: number): string {
  const diffSec = Math.max(
    0,
    Math.floor((nowMs - new Date(startedAtIso).getTime()) / 1000)
  );
  const hrs = Math.floor(diffSec / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;
  return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(
    secs
  ).padStart(2, "0")}`;
}

function formatElapsedReadable(startedAtIso: string, nowMs: number): string {
  const diffMin = Math.max(
    0,
    Math.floor((nowMs - new Date(startedAtIso).getTime()) / 60000)
  );
  if (diffMin < 60) return `${diffMin} min`;
  const h = Math.floor(diffMin / 60);
  const m = diffMin % 60;
  return m === 0 ? `${h} hr` : `${h} hr ${m} min`;
}

export function GeneratorRunPanel({
  selectedGenerator,
  activeRun,
  staffNames,
  currentUserName,
  startDialogOpen,
  onStartDialogOpenChange,
  onRefresh,
}: GeneratorRunPanelProps) {
  const [nowMs, setNowMs] = React.useState<number>(() => Date.now());
  const [stopDialogOpen, setStopDialogOpen] = React.useState(false);
  const [operatorName, setOperatorName] = React.useState(currentUserName);
  const [purpose, setPurpose] = React.useState<"outage" | "testing" | "maintenance">(
    "outage"
  );
  const [startNotes, setStartNotes] = React.useState("");
  const [signedByName, setSignedByName] = React.useState(currentUserName);
  const [stopNotes, setStopNotes] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  // Reset start dialog fields whenever opened
  React.useEffect(() => {
    if (!startDialogOpen) return;
    setOperatorName(currentUserName);
    setPurpose("outage");
    setStartNotes("");
  }, [startDialogOpen, currentUserName]);

  // Smooth 1-second live elapsed timer while a generator session is running
  React.useEffect(() => {
    if (!activeRun) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [activeRun]);

  // 30-second visibility-aware smart polling (replacing Supabase Realtime)
  React.useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        onRefresh();
      }
    }, 30000);
    return () => window.clearInterval(id);
  }, [onRefresh]);

  const openStopDialog = () => {
    setSignedByName(currentUserName);
    setStopNotes(activeRun?.notes ?? "");
    setStopDialogOpen(true);
  };

  const handleStart = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGenerator) return;
    setSubmitting(true);
    try {
      const res = await startGeneratorRun({
        generatorId: selectedGenerator.id,
        operatorName: operatorName.trim() || currentUserName,
        purpose,
        notes: startNotes.trim() || null,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Generator run started");
      onStartDialogOpenChange(false);
      onRefresh();
    } finally {
      setSubmitting(false);
    }
  };

  const handleStop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRun) return;
    setSubmitting(true);
    try {
      const res = await stopGeneratorRun({
        runId: activeRun.id,
        signedByName: signedByName.trim() || null,
        notes: stopNotes.trim() || null,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        `Generator stopped (${res.data.durationMinutes ?? 0} mins logged)`
      );
      setStopDialogOpen(false);
      onRefresh();
    } finally {
      setSubmitting(false);
    }
  };

  const isSameOperator =
    activeRun !== null &&
    currentUserName.trim().toLowerCase() ===
      activeRun.operatorName.trim().toLowerCase();

  return (
    <>
      {/* Exact v1 Active Run Banner (only displayed when generator is actively running) */}
      {activeRun && selectedGenerator && (
        <Card className="border-2 border-primary/40 bg-gradient-to-r from-primary/5 to-primary/10 shadow-md">
          <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="relative shrink-0">
                <div className="w-3 h-3 rounded-full bg-primary animate-pulse" />
                <div className="absolute inset-0 w-3 h-3 rounded-full bg-primary animate-ping opacity-50" />
              </div>
              <div>
                <p className="text-xs uppercase font-bold text-primary tracking-wider">
                  Generator Running
                </p>
                <p className="text-sm font-semibold mt-0.5">
                  {selectedGenerator.name} • Started{" "}
                  <span className="font-mono">{activeRun.onTime}</span>
                  <span className="text-muted-foreground ml-2 font-mono">
                    ({formatElapsedReadable(activeRun.startedAt, nowMs)} /{" "}
                    {formatElapsedClock(activeRun.startedAt, nowMs)} elapsed)
                  </span>
                </p>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Operator:{" "}
                  <span className="font-semibold text-foreground">
                    {activeRun.operatorName}
                  </span>
                  {!isSameOperator && (
                    <span className="ml-1.5 text-amber-600 dark:text-amber-400">
                      (override stop available)
                    </span>
                  )}
                </p>
              </div>
            </div>

            <Button
              type="button"
              onClick={openStopDialog}
              variant={!isSameOperator ? "outline" : "destructive"}
              className={cn(
                "cursor-pointer w-full sm:w-auto gap-1.5",
                !isSameOperator &&
                  "border-amber-500/40 text-amber-600 dark:text-amber-400 hover:bg-amber-500/10"
              )}
            >
              {!isSameOperator ? (
                <AlertTriangle className="h-4 w-4" />
              ) : (
                <Clock className="h-4 w-4" />
              )}
              {!isSameOperator ? "Force Stop" : "Stop Run Now"}
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Start Run Compact Dialog */}
      <Dialog open={startDialogOpen} onOpenChange={onStartDialogOpenChange}>
        <DialogContent className="max-w-[440px] bg-card/95 border border-border/60 rounded-3xl shadow-xl backdrop-blur-md p-5">
          <DialogHeader>
            <DialogTitle>Start Generator Run</DialogTitle>
            <DialogDescription>
              Log a live power run for {selectedGenerator?.name}. Elapsed duration will
              be tracked automatically.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleStart} className="space-y-3 pt-1">
            <div className="space-y-1.5">
              <Label htmlFor="start-operator">Operator Name</Label>
              <Input
                id="start-operator"
                value={operatorName}
                onChange={(e) => setOperatorName(e.target.value)}
                placeholder="e.g. Tanvir Ahmed"
                required
              />
              {staffNames.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-1">
                  {staffNames.slice(0, 6).map((name) => (
                    <Button
                      key={name}
                      type="button"
                      size="sm"
                      variant={operatorName === name ? "secondary" : "ghost"}
                      className="h-6 px-2 text-xs cursor-pointer"
                      onClick={() => setOperatorName(name)}
                    >
                      {name}
                    </Button>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="start-purpose">Purpose</Label>
              <Select
                value={purpose}
                onValueChange={(v) =>
                  setPurpose(v as "outage" | "testing" | "maintenance")
                }
              >
                <SelectTrigger id="start-purpose" className="cursor-pointer">
                  <SelectValue placeholder="Select run purpose" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="outage">Power Outage (Load Shedding)</SelectItem>
                  <SelectItem value="testing">Routine Testing</SelectItem>
                  <SelectItem value="maintenance">Maintenance Check</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="start-notes">Notes (Optional)</Label>
              <Textarea
                id="start-notes"
                rows={2}
                value={startNotes}
                onChange={(e) => setStartNotes(e.target.value)}
                placeholder="e.g. Main feeder outage during client demo"
              />
            </div>

            <DialogFooter className="pt-2 gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => onStartDialogOpenChange(false)}
                disabled={submitting}
                className="rounded-xl cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={submitting}
                className="gap-1.5 rounded-xl cursor-pointer"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                {submitting ? "Starting..." : "Start Now"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Stop Run Compact Dialog */}
      <Dialog open={stopDialogOpen} onOpenChange={setStopDialogOpen}>
        <DialogContent className="max-w-[440px] bg-card/95 border border-border/60 rounded-3xl shadow-xl backdrop-blur-md p-5">
          <DialogHeader>
            <DialogTitle>Stop Generator Run</DialogTitle>
            <DialogDescription>
              Finalize this running session and add elapsed hours to the generator meter.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleStop} className="space-y-3 pt-1">
            {activeRun && (
              <div className="rounded-xl bg-muted/40 border border-border/50 p-3 flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Live Elapsed Time</span>
                <span className="font-mono font-bold text-base text-foreground">
                  {formatElapsedClock(activeRun.startedAt, nowMs)}
                </span>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="stop-signed-by">Stopped / Verified By</Label>
              <Input
                id="stop-signed-by"
                value={signedByName}
                onChange={(e) => setSignedByName(e.target.value)}
                placeholder="e.g. Rakib Hasan"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="stop-notes">Closing Notes (Optional)</Label>
              <Textarea
                id="stop-notes"
                rows={2}
                value={stopNotes}
                onChange={(e) => setStopNotes(e.target.value)}
                placeholder="e.g. Grid power restored cleanly"
              />
            </div>

            <DialogFooter className="pt-2 gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setStopDialogOpen(false)}
                disabled={submitting}
                className="rounded-xl cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="destructive"
                disabled={submitting}
                className="gap-1.5 rounded-xl cursor-pointer"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                {submitting ? "Stopping..." : "Confirm Stop"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
