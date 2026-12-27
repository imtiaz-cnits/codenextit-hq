"use client";

import * as React from "react";
import { GeneratorFuelType, GeneratorStatus } from "@prisma/client";
import { Clock, Cpu, Gauge, Users } from "lucide-react";
import { toast } from "sonner";
import {
  createGenerator,
  createMaintenanceLog,
  createManualRunLog,
  createRefuelingLog,
  updateGenerator,
  updateRunLog,
  type GeneratorDto,
  type GeneratorMaintenanceLogDto,
  type GeneratorRefuelingLogDto,
  type GeneratorRunLogDto,
} from "@/app/actions/generator";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FlatDatePicker } from "@/components/ui/flat-date-picker";
import { FlatTimePicker } from "@/components/ui/flat-time-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetSectionCard,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { formatCurrency, formatDate, toLocalDateString } from "@/lib/format";

function parse12hOr24hTo24h(raw: string | null | undefined): string {
  if (!raw) return "09:00";
  const trimmed = raw.trim();
  const m12 = /^(\d{1,2}):(\d{2})\s*(am|pm)$/i.exec(trimmed);
  if (m12) {
    let h = Number.parseInt(m12[1], 10);
    const min = Number.parseInt(m12[2], 10);
    const ap = m12[3].toUpperCase();
    if (ap === "AM" && h === 12) h = 0;
    if (ap === "PM" && h !== 12) h += 12;
    return `${String(Math.min(23, Math.max(0, h))).padStart(2, "0")}:${String(
      Math.min(59, Math.max(0, min))
    ).padStart(2, "0")}`;
  }
  const m24 = /^(\d{1,2}):(\d{2})/.exec(trimmed);
  if (m24) {
    return `${String(Math.min(23, Number.parseInt(m24[1], 10))).padStart(2, "0")}:${String(
      Math.min(59, Number.parseInt(m24[2], 10))
    ).padStart(2, "0")}`;
  }
  return "09:00";
}

function previewDurationMinutes(on24: string, off24: string): number {
  const [h1, m1] = on24.split(":").map((n) => Number.parseInt(n, 10) || 0);
  const [h2, m2] = off24.split(":").map((n) => Number.parseInt(n, 10) || 0);
  const start = h1 * 60 + m1;
  let end = h2 * 60 + m2;
  if (end <= start) end += 24 * 60;
  return Math.max(1, end - start);
}

// ---------------------------------------------------------------------------
// 1. Generator Asset Sheet (Create / Edit)
// ---------------------------------------------------------------------------

interface GeneratorFormSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: GeneratorDto | null;
  onSaved: (generatorId: string) => void;
}

export function GeneratorFormSheet({
  open,
  onOpenChange,
  editing,
  onSaved,
}: GeneratorFormSheetProps) {
  const [name, setName] = React.useState("");
  const [model, setModel] = React.useState("");
  const [capacity, setCapacity] = React.useState("");
  const [fuelType, setFuelType] = React.useState<GeneratorFuelType>(GeneratorFuelType.PETROL);
  const [fuelCapacity, setFuelCapacity] = React.useState("15");
  const [currentHours, setCurrentHours] = React.useState("0");
  const [status, setStatus] = React.useState<GeneratorStatus>(GeneratorStatus.ACTIVE);
  const [notes, setNotes] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    if (editing) {
      setName(editing.name);
      setModel(editing.model ?? "");
      setCapacity(editing.capacity ?? "");
      setFuelType(editing.fuelType);
      setFuelCapacity(String(editing.fuelCapacity));
      setCurrentHours(String(editing.currentHours));
      setStatus(editing.status);
      setNotes(editing.notes ?? "");
    } else {
      setName("");
      setModel("");
      setCapacity("");
      setFuelType(GeneratorFuelType.PETROL);
      setFuelCapacity("15");
      setCurrentHours("0");
      setStatus(GeneratorStatus.ACTIVE);
      setNotes("");
    }
  }, [open, editing]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        model: model.trim() || null,
        capacity: capacity.trim() || null,
        fuelType,
        fuelCapacity: Number.parseFloat(fuelCapacity) || 0,
        currentHours: Number.parseFloat(currentHours) || 0,
        status,
        notes: notes.trim() || null,
      };
      const res = editing
        ? await updateGenerator({ ...payload, id: editing.id })
        : await createGenerator(payload);

      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(editing ? "Generator updated" : "Generator created");
      onOpenChange(false);
      onSaved(res.data.id);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex flex-col h-full p-0 w-full sm:max-w-2xl">
        <div className="relative overflow-hidden py-4 px-6 border-b border-primary/15 bg-gradient-to-br from-primary/[0.08] via-card/90 to-primary-glow/[0.05] shrink-0 pr-14">
          <SheetHeader>
            <SheetTitle>{editing ? "Edit Generator Unit" : "Add Generator Unit"}</SheetTitle>
            <SheetDescription>
              Configure hardware specifications, fuel tank capacity, and meter reading.
            </SheetDescription>
          </SheetHeader>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto p-[10px] sm:p-4 space-y-[10px] sm:space-y-3.5">
            <SheetSectionCard icon={<Cpu />} title="Generator Identity">
              <div className="space-y-1.5">
                <Label htmlFor="gen-name">Generator Name</Label>
                <Input
                  id="gen-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. HQ Primary Generator"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="gen-model">Brand / Model</Label>
                  <Input
                    id="gen-model"
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    placeholder="e.g. Honda EG6500CXS"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="gen-capacity">Power Capacity</Label>
                  <Input
                    id="gen-capacity"
                    value={capacity}
                    onChange={(e) => setCapacity(e.target.value)}
                    placeholder="e.g. 6.5 kVA"
                  />
                </div>
              </div>
            </SheetSectionCard>

            <SheetSectionCard icon={<Gauge />} title="Specs & Meter Reading">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="gen-fuel-type">Fuel Type</Label>
                  <Select
                    value={fuelType}
                    onValueChange={(v) => setFuelType(v as GeneratorFuelType)}
                  >
                    <SelectTrigger id="gen-fuel-type">
                      <SelectValue placeholder="Select fuel type" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={GeneratorFuelType.PETROL}>Petrol</SelectItem>
                      <SelectItem value={GeneratorFuelType.OCTANE}>Octane</SelectItem>
                      <SelectItem value={GeneratorFuelType.DIESEL}>Diesel</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="gen-status">Operational Status</Label>
                  <Select
                    value={status}
                    onValueChange={(v) => setStatus(v as GeneratorStatus)}
                  >
                    <SelectTrigger id="gen-status">
                      <SelectValue placeholder="Select status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={GeneratorStatus.ACTIVE}>Active</SelectItem>
                      <SelectItem value={GeneratorStatus.STANDBY}>Standby</SelectItem>
                      <SelectItem value={GeneratorStatus.MAINTENANCE}>Maintenance</SelectItem>
                      <SelectItem value={GeneratorStatus.BROKEN}>Broken / Out of Service</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="gen-tank">Tank Capacity (Liters)</Label>
                  <Input
                    id="gen-tank"
                    type="number"
                    step="0.1"
                    min="0"
                    value={fuelCapacity}
                    onChange={(e) => setFuelCapacity(e.target.value)}
                    placeholder="e.g. 24"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="gen-hours">Current Meter Hours</Label>
                  <Input
                    id="gen-hours"
                    type="number"
                    step="0.1"
                    min="0"
                    value={currentHours}
                    onChange={(e) => setCurrentHours(e.target.value)}
                    placeholder="e.g. 142.5"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="gen-notes">Notes</Label>
                <Textarea
                  id="gen-notes"
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Located on ground floor generator bay; oil change every 50 hours"
                />
              </div>
            </SheetSectionCard>
          </div>

          <div className="py-3.5 px-6 border-t border-primary/15 shrink-0 bg-muted/20 backdrop-blur-sm">
            <SheetFooter>
              <Button type="submit" className="w-full" disabled={saving}>
                {saving ? "Saving..." : editing ? "Save Generator Changes" : "Create Generator"}
              </Button>
            </SheetFooter>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}

// ---------------------------------------------------------------------------
// 2. Manual Run Log Sheet (Create / Edit)
// ---------------------------------------------------------------------------

interface ManualRunSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  generatorId: string;
  editing: GeneratorRunLogDto | null;
  currentUserName: string;
  onSaved: () => void;
}

export function ManualRunSheet({
  open,
  onOpenChange,
  generatorId,
  editing,
  currentUserName,
  onSaved,
}: ManualRunSheetProps) {
  const [date, setDate] = React.useState(() => toLocalDateString(new Date()));
  const [onTime24, setOnTime24] = React.useState("10:00");
  const [offTime24, setOffTime24] = React.useState("11:30");
  const [operatorName, setOperatorName] = React.useState(currentUserName);
  const [signedByName, setSignedByName] = React.useState("");
  const [purpose, setPurpose] = React.useState<"outage" | "testing" | "maintenance">("outage");
  const [notes, setNotes] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    if (editing) {
      setDate(editing.date);
      setOnTime24(parse12hOr24hTo24h(editing.onTime));
      setOffTime24(parse12hOr24hTo24h(editing.offTime ?? editing.onTime));
      setOperatorName(editing.operatorName);
      setSignedByName(editing.signedByName ?? "");
      setPurpose(
        editing.purpose === "testing" || editing.purpose === "maintenance"
          ? editing.purpose
          : "outage"
      );
      setNotes(editing.notes ?? "");
    } else {
      setDate(toLocalDateString(new Date()));
      setOnTime24("10:00");
      setOffTime24("11:00");
      setOperatorName(currentUserName);
      setSignedByName("");
      setPurpose("outage");
      setNotes("");
    }
  }, [open, editing, currentUserName]);

  const mins = previewDurationMinutes(onTime24, offTime24);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        generatorId,
        date,
        onTime24,
        offTime24,
        operatorName: operatorName.trim(),
        signedByName: signedByName.trim() || null,
        purpose,
        notes: notes.trim() || null,
      };
      const res = editing
        ? await updateRunLog({ ...payload, id: editing.id })
        : await createManualRunLog(payload);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(editing ? "Run log updated" : "Manual run log added");
      onOpenChange(false);
      onSaved();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex flex-col h-full p-0 w-full sm:max-w-2xl">
        <div className="relative overflow-hidden py-4 px-6 border-b border-primary/15 bg-gradient-to-br from-primary/[0.08] via-card/90 to-primary-glow/[0.05] shrink-0 pr-14">
          <SheetHeader>
            <SheetTitle>{editing ? "Edit Run Log" : "Log Past Generator Run"}</SheetTitle>
            <SheetDescription>
              Record a completed generator run. Generator meter hours update automatically.
            </SheetDescription>
          </SheetHeader>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto p-[10px] sm:p-4 space-y-[10px] sm:space-y-3.5">
            <SheetSectionCard icon={<Clock />} title="Run Schedule">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label>Run Date</Label>
                  <FlatDatePicker
                    date={date}
                    onChange={setDate}
                    placeholder="Select run date"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="run-purpose">Purpose</Label>
                  <Select
                    value={purpose}
                    onValueChange={(v) => setPurpose(v as "outage" | "testing" | "maintenance")}
                  >
                    <SelectTrigger id="run-purpose">
                      <SelectValue placeholder="Select purpose" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="outage">Power Outage</SelectItem>
                      <SelectItem value="testing">Routine Testing</SelectItem>
                      <SelectItem value="maintenance">Maintenance</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label>ON Time</Label>
                  <FlatTimePicker
                    value={onTime24}
                    onChange={setOnTime24}
                    placeholder="Select start time"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>OFF Time</Label>
                  <FlatTimePicker
                    value={offTime24}
                    onChange={setOffTime24}
                    placeholder="Select stop time"
                  />
                </div>
              </div>

              <div className="rounded-xl bg-indigo-50/60 dark:bg-indigo-500/10 border border-indigo-200/70 dark:border-indigo-500/25 px-3 py-2 text-xs flex items-center justify-between">
                <span className="text-muted-foreground">Calculated Duration</span>
                <span className="font-mono font-semibold text-foreground">
                  {Math.floor(mins / 60)}h {mins % 60}m ({mins} mins)
                </span>
              </div>
            </SheetSectionCard>

            <SheetSectionCard icon={<Users />} title="Operator & Notes">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="run-operator">Operator Name</Label>
                  <Input
                    id="run-operator"
                    value={operatorName}
                    onChange={(e) => setOperatorName(e.target.value)}
                    placeholder="e.g. Tanvir Ahmed"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="run-signed">Verified / Signed By</Label>
                  <Input
                    id="run-signed"
                    value={signedByName}
                    onChange={(e) => setSignedByName(e.target.value)}
                    placeholder="e.g. Office Manager"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="run-notes">Notes (Optional)</Label>
                <Textarea
                  id="run-notes"
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Load shedding from 2:00 PM to 3:15 PM"
                />
              </div>
            </SheetSectionCard>
          </div>

          <div className="py-3.5 px-6 border-t border-primary/15 shrink-0 bg-muted/20 backdrop-blur-sm">
            <SheetFooter>
              <Button type="submit" className="w-full" disabled={saving}>
                {saving ? "Saving..." : editing ? "Save Run Log" : "Add Run Log"}
              </Button>
            </SheetFooter>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}

// ---------------------------------------------------------------------------
// 3. Refueling Compact Dialog
// ---------------------------------------------------------------------------

interface RefuelingDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  generatorId: string;
  defaultFuelType: GeneratorFuelType;
  onSaved: () => void;
}

export function RefuelingDialog({
  open,
  onOpenChange,
  generatorId,
  defaultFuelType,
  onSaved,
}: RefuelingDialogProps) {
  const [date, setDate] = React.useState(() => toLocalDateString(new Date()));
  const [time24, setTime24] = React.useState("12:00");
  const [itemType, setItemType] = React.useState<"petrol" | "octane" | "diesel" | "mobil">("petrol");
  const [litersAdded, setLitersAdded] = React.useState("");
  const [cost, setCost] = React.useState("");
  const [vendor, setVendor] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setDate(toLocalDateString(new Date()));
    setTime24("12:00");
    setItemType(
      defaultFuelType === GeneratorFuelType.DIESEL
        ? "diesel"
        : defaultFuelType === GeneratorFuelType.OCTANE
          ? "octane"
          : "petrol"
    );
    setLitersAdded("");
    setCost("");
    setVendor("");
    setNotes("");
  }, [open, defaultFuelType]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await createRefuelingLog({
        generatorId,
        date,
        time24,
        itemType,
        litersAdded: Number.parseFloat(litersAdded),
        cost: Number.parseFloat(cost) || 0,
        currency: "BDT",
        vendor: vendor.trim() || null,
        notes: notes.trim() || null,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Refueling entry logged");
      onOpenChange(false);
      onSaved();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md p-5">
        <DialogHeader>
          <DialogTitle>Log Fuel / Mobil Refill</DialogTitle>
          <DialogDescription>
            Record fuel or engine oil (mobil) added to the generator.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3 pt-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Refuel Date</Label>
              <FlatDatePicker date={date} onChange={setDate} placeholder="Select date" />
            </div>
            <div className="space-y-1.5">
              <Label>Time</Label>
              <FlatTimePicker value={time24} onChange={setTime24} placeholder="Select time" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="refuel-type">Item Type</Label>
              <Select
                value={itemType}
                onValueChange={(v) =>
                  setItemType(v as "petrol" | "octane" | "diesel" | "mobil")
                }
              >
                <SelectTrigger id="refuel-type">
                  <SelectValue placeholder="Select fuel item" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="petrol">Petrol</SelectItem>
                  <SelectItem value="octane">Octane</SelectItem>
                  <SelectItem value="diesel">Diesel</SelectItem>
                  <SelectItem value="mobil">Engine Oil (Mobil)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="refuel-liters">Quantity (Liters)</Label>
              <Input
                id="refuel-liters"
                type="number"
                step="0.01"
                min="0.01"
                value={litersAdded}
                onChange={(e) => setLitersAdded(e.target.value)}
                placeholder="e.g. 10.5"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="refuel-cost">Total Cost (BDT)</Label>
              <Input
                id="refuel-cost"
                type="number"
                step="0.01"
                min="0"
                value={cost}
                onChange={(e) => setCost(e.target.value)}
                placeholder="e.g. 1350"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="refuel-vendor">Fuel Station / Vendor</Label>
              <Input
                id="refuel-vendor"
                value={vendor}
                onChange={(e) => setVendor(e.target.value)}
                placeholder="e.g. Padma Filling Station"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="refuel-notes">Notes (Optional)</Label>
            <Textarea
              id="refuel-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Filled jerrycan + topped up tank"
            />
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Log Refueling"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// 4. Maintenance Compact Dialog
// ---------------------------------------------------------------------------

interface MaintenanceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  generatorId: string;
  currentHours: number;
  onSaved: () => void;
}

export function MaintenanceDialog({
  open,
  onOpenChange,
  generatorId,
  currentHours,
  onSaved,
}: MaintenanceDialogProps) {
  const [serviceDate, setServiceDate] = React.useState(() => toLocalDateString(new Date()));
  const [serviceType, setServiceType] = React.useState("");
  const [hoursAtService, setHoursAtService] = React.useState(String(currentHours));
  const [cost, setCost] = React.useState("");
  const [performedBy, setPerformedBy] = React.useState("");
  const [details, setDetails] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setServiceDate(toLocalDateString(new Date()));
    setServiceType("");
    setHoursAtService(currentHours > 0 ? String(currentHours) : "");
    setCost("");
    setPerformedBy("");
    setDetails("");
  }, [open, currentHours]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const parsedHours = hoursAtService.trim() ? Number.parseFloat(hoursAtService) : null;
      const res = await createMaintenanceLog({
        generatorId,
        serviceDate,
        serviceType: serviceType.trim(),
        hoursAtService: parsedHours !== null && Number.isFinite(parsedHours) ? parsedHours : null,
        cost: Number.parseFloat(cost) || 0,
        currency: "BDT",
        performedBy: performedBy.trim() || null,
        details: details.trim() || null,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Maintenance record logged");
      onOpenChange(false);
      onSaved();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md p-5">
        <DialogHeader>
          <DialogTitle>Log Generator Maintenance</DialogTitle>
          <DialogDescription>
            Track servicing, oil changes, spark plug replacements, or repairs.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3 pt-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Service Date</Label>
              <FlatDatePicker
                date={serviceDate}
                onChange={setServiceDate}
                placeholder="Select service date"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="maint-hours">Meter Hours at Service</Label>
              <Input
                id="maint-hours"
                type="number"
                step="0.1"
                min="0"
                value={hoursAtService}
                onChange={(e) => setHoursAtService(e.target.value)}
                placeholder="e.g. 150.0"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="maint-type">Service Type</Label>
            <Input
              id="maint-type"
              value={serviceType}
              onChange={(e) => setServiceType(e.target.value)}
              placeholder="e.g. Oil Change & Air Filter Cleaning"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="maint-cost">Total Cost (BDT)</Label>
              <Input
                id="maint-cost"
                type="number"
                step="0.01"
                min="0"
                value={cost}
                onChange={(e) => setCost(e.target.value)}
                placeholder="e.g. 2500"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="maint-by">Technician / Workshop</Label>
              <Input
                id="maint-by"
                value={performedBy}
                onChange={(e) => setPerformedBy(e.target.value)}
                placeholder="e.g. Rahman Electric Service"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="maint-details">Details (Optional)</Label>
            <Textarea
              id="maint-details"
              rows={2}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="e.g. Replaced 10W-30 oil, cleaned carburetor, checked battery terminals"
            />
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Save Maintenance"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// 5. Compact Read-Only Detail View Modal (v1 Quick View for Run / Refuel / Service / Equipment)
// ---------------------------------------------------------------------------

export type GeneratorViewItem =
  | { type: "run"; data: GeneratorRunLogDto }
  | { type: "refuel"; data: GeneratorRefuelingLogDto }
  | { type: "maintenance"; data: GeneratorMaintenanceLogDto }
  | { type: "equipment"; data: GeneratorDto };

interface GeneratorDetailViewDialogProps {
  item: GeneratorViewItem | null;
  generatorName: string;
  onClose: () => void;
}

function DetailRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-1.5 border-b border-border/30 last:border-0 text-xs">
      <span className="text-muted-foreground font-medium shrink-0">{label}</span>
      <span className="font-semibold text-foreground text-right break-words">{value}</span>
    </div>
  );
}

export function GeneratorDetailViewDialog({
  item,
  generatorName,
  onClose,
}: GeneratorDetailViewDialogProps) {
  const title =
    item?.type === "run"
      ? "Outage Run Details"
      : item?.type === "refuel"
        ? "Fuel Account Details"
        : item?.type === "maintenance"
          ? "Service Record Details"
          : "Generator Equipment Details";

  return (
    <Dialog open={item !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-[440px] bg-card/95 border border-border/60 rounded-3xl shadow-xl backdrop-blur-md p-5">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {item?.type === "equipment" ? item.data.name : generatorName}
          </DialogDescription>
        </DialogHeader>

        {item?.type === "run" && (
          <div className="rounded-2xl bg-muted/25 border border-border/40 p-3.5 space-y-1">
            <DetailRow label="Date" value={formatDate(item.data.date || item.data.startedAt)} />
            <DetailRow label="Operator" value={item.data.operatorName || "—"} />
            <DetailRow label="Verified / Signed By" value={item.data.signedByName || "—"} />
            <DetailRow label="On Time" value={<span className="font-mono">{item.data.onTime}</span>} />
            <DetailRow
              label="Off Time"
              value={<span className="font-mono">{item.data.offTime || "Active"}</span>}
            />
            <DetailRow
              label="Duration"
              value={
                item.data.durationMinutes !== null
                  ? `${Math.floor(item.data.durationMinutes / 60)} hr ${item.data.durationMinutes % 60} min`
                  : "Running"
              }
            />
            <DetailRow label="Purpose" value={<span className="capitalize">{item.data.purpose}</span>} />
            {item.data.notes && <DetailRow label="Notes" value={item.data.notes} />}
          </div>
        )}

        {item?.type === "refuel" && (
          <div className="rounded-2xl bg-muted/25 border border-border/40 p-3.5 space-y-1">
            <DetailRow label="Date Refueled" value={formatDate(item.data.refueledAt)} />
            <DetailRow
              label="Item Type"
              value={<span className="capitalize">{item.data.itemType}</span>}
            />
            <DetailRow label="Quantity" value={`${item.data.litersAdded} Liters`} />
            <DetailRow
              label="Total Cost"
              value={formatCurrency(item.data.cost, item.data.currency)}
            />
            <DetailRow
              label="Rate / Liter"
              value={
                item.data.litersAdded > 0
                  ? `${formatCurrency(item.data.cost / item.data.litersAdded, item.data.currency)}/L`
                  : "—"
              }
            />
            <DetailRow label="Vendor" value={item.data.vendor || "—"} />
            <DetailRow label="Logged By" value={item.data.loggedByName || "—"} />
            {item.data.notes && <DetailRow label="Notes" value={item.data.notes} />}
          </div>
        )}

        {item?.type === "maintenance" && (
          <div className="rounded-2xl bg-muted/25 border border-border/40 p-3.5 space-y-1">
            <DetailRow label="Service Date" value={formatDate(item.data.serviceDate)} />
            <DetailRow label="Service Type" value={item.data.serviceType} />
            <DetailRow
              label="Cost"
              value={formatCurrency(item.data.cost, item.data.currency)}
            />
            <DetailRow
              label="Meter Hours"
              value={
                item.data.hoursAtService !== null
                  ? `${item.data.hoursAtService.toFixed(1)} hrs`
                  : "—"
              }
            />
            <DetailRow label="Performed By" value={item.data.performedBy || "—"} />
            {item.data.details && <DetailRow label="Details" value={item.data.details} />}
          </div>
        )}

        {item?.type === "equipment" && (
          <div className="rounded-2xl bg-muted/25 border border-border/40 p-3.5 space-y-1">
            <DetailRow label="Generator Name" value={item.data.name} />
            <DetailRow label="Engine Model" value={item.data.model || "—"} />
            <DetailRow label="Capacity" value={item.data.capacity || "—"} />
            <DetailRow
              label="Fuel Type"
              value={<span className="capitalize">{item.data.fuelType.toLowerCase()}</span>}
            />
            <DetailRow label="Tank Capacity" value={`${item.data.fuelCapacity} Liters`} />
            <DetailRow label="Current Meter" value={`${item.data.currentHours.toFixed(1)} hrs`} />
            <DetailRow label="Status" value={item.data.status} />
            {item.data.notes && <DetailRow label="Notes" value={item.data.notes} />}
          </div>
        )}

        <DialogFooter className="pt-1">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            className="w-full rounded-xl cursor-pointer"
          >
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
