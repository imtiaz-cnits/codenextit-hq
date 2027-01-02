"use client";

import { useEffect, useState } from "react";
import { CalendarPlus, Loader2, ShieldOff } from "lucide-react";
import { toast } from "sonner";
import {
  extendGraceOverride,
  type SerializedSoftwareInstance,
} from "@/app/actions/licenses";
import { Button } from "@/components/ui/button";
import { FlatDatePicker } from "@/components/ui/flat-date-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toLocalDateString } from "@/lib/format";

interface GraceOverrideDialogProps {
  instance: SerializedSoftwareInstance | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUpdated: () => void;
}

function addDaysFromDhakaToday(days: number): string {
  const todayIso = toLocalDateString(new Date());
  const baseMs = Date.parse(`${todayIso}T00:00:00.000Z`);
  return new Date(baseMs + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function GraceOverrideDialog({
  instance,
  open,
  onOpenChange,
  onUpdated,
}: GraceOverrideDialogProps) {
  const [overrideDate, setOverrideDate] = useState("");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open || !instance) return;
    setOverrideDate(instance.manualOverrideUntil ?? addDaysFromDhakaToday(3));
    setReason(instance.overrideReason ?? "");
  }, [open, instance]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!instance) return;
    if (!overrideDate) {
      toast.error("Please select an override expiration date.");
      return;
    }
    if (!reason.trim()) {
      toast.error("Please enter a short reason for this grace override.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await extendGraceOverride(instance.id, overrideDate, reason.trim());
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`Grace override active until ${overrideDate} (Status: ${res.data.status}).`);
      const hook = res.data.unlockWebhookResult;
      if (hook) {
        if (hook.ok) {
          toast.success(`Unlock webhook delivered (HTTP ${hook.statusCode ?? 200}).`);
        } else {
          toast.warning(
            `Unlock webhook skipped/failed: ${hook.reason ?? `HTTP ${hook.statusCode ?? "error"}`}`
          );
        }
      }
      onOpenChange(false);
      onUpdated();
    } finally {
      setSubmitting(false);
    }
  };

  const handleClear = async () => {
    if (!instance) return;
    setSubmitting(true);
    try {
      const res = await extendGraceOverride(instance.id, null, null);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`Manual override cleared (Status: ${res.data.status}).`);
      onOpenChange(false);
      onUpdated();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md p-5 space-y-3">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg">
            <CalendarPlus className="h-5 w-5 text-primary shrink-0" />
            <span>Grace Period Override</span>
          </DialogTitle>
          <DialogDescription className="text-xs">
            Temporarily prevent automatic suspension for{" "}
            <strong>{instance?.appName}</strong> even with overdue invoices.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSave} className="space-y-3">
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Quick Presets</Label>
            <div className="grid grid-cols-3 gap-2">
              {[3, 7, 14].map((days) => (
                <Button
                  key={days}
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 text-xs cursor-pointer"
                  onClick={() => setOverrideDate(addDaysFromDhakaToday(days))}
                >
                  +{days} Days
                </Button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Override Until Date *</Label>
            <FlatDatePicker
              date={overrideDate}
              onChange={setOverrideDate}
              placeholder="Select grace expiration date"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="grace-reason">Override Reason *</Label>
            <Input
              id="grace-reason"
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Client bank transfer clearing — 3 day extension approved"
            />
          </div>

          <DialogFooter className="flex flex-col sm:flex-row gap-2 pt-2">
            {instance?.manualOverrideUntil && (
              <Button
                type="button"
                variant="outline"
                className="text-destructive hover:text-destructive cursor-pointer"
                disabled={submitting}
                onClick={() => void handleClear()}
              >
                <ShieldOff className="mr-1.5 h-3.5 w-3.5" />
                Clear Override
              </Button>
            )}
            <Button type="submit" className="flex-1 cursor-pointer" disabled={submitting}>
              {submitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Applying...
                </>
              ) : (
                "Apply Override"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
