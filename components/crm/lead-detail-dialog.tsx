"use client";

import { useEffect, useState } from "react";
import type { LeadStage } from "@prisma/client";
import { Loader2, Save, Trash2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import {
  convertLeadToClient,
  deleteLead,
  updateLead,
  type SerializedLead,
} from "@/app/actions/leads";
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
import { LEAD_STAGES } from "./lead-form-sheet";

interface LeadDetailDialogProps {
  lead: SerializedLead | null;
  onClose: () => void;
  onChanged: () => Promise<void>;
}

export function LeadDetailDialog({ lead, onClose, onChanged }: LeadDetailDialogProps) {
  const [draft, setDraft] = useState<SerializedLead | null>(lead);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [confirmConvertOpen, setConfirmConvertOpen] = useState(false);

  useEffect(() => {
    setDraft(lead);
  }, [lead]);

  if (!draft) return null;

  async function handleSave() {
    if (!draft) return;
    setSaving(true);
    const res = await updateLead({
      id: draft.id,
      title: draft.title,
      companyName: draft.companyName,
      contactPerson: draft.contactPerson,
      email: draft.email,
      phone: draft.phone,
      source: draft.source,
      stage: draft.stage,
      estimatedValue: draft.estimatedValue,
      currency: draft.currency,
      notes: draft.notes,
    });
    setSaving(false);

    if (!res.ok) {
      toast.error(res.error);
      return;
    }

    toast.success("Lead updated.");
    onClose();
    await onChanged();
  }

  async function handleConvert() {
    if (!draft) return;
    setSaving(true);
    const res = await convertLeadToClient(draft.id);
    setSaving(false);
    setConfirmConvertOpen(false);

    if (!res.ok) {
      toast.error(res.error);
      return;
    }

    toast.success(`Converted "${res.data.companyName}" into a Client and marked lead WON.`);
    onClose();
    await onChanged();
  }

  async function handleDelete() {
    if (!draft) return;
    setSaving(true);
    const res = await deleteLead(draft.id);
    setSaving(false);
    setConfirmDeleteOpen(false);

    if (!res.ok) {
      toast.error(res.error);
      return;
    }

    toast.success("Lead deleted.");
    onClose();
    await onChanged();
  }

  return (
    <>
      <Dialog open={Boolean(lead)} onOpenChange={(o) => !o && onClose()}>
        <DialogContent className="sm:max-w-xl rounded-2xl p-5 space-y-3">
          <DialogHeader>
            <DialogTitle>Lead Details</DialogTitle>
            <DialogDescription>
              Edit opportunity details, convert to an active client, or delete.
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Title</Label>
              <Input
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                placeholder="e.g. Custom ERP Project"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Company</Label>
              <Input
                value={draft.companyName}
                onChange={(e) => setDraft({ ...draft, companyName: e.target.value })}
                placeholder="e.g. Acme Ltd."
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Contact Person</Label>
              <Input
                value={draft.contactPerson ?? ""}
                onChange={(e) => setDraft({ ...draft, contactPerson: e.target.value })}
                placeholder="e.g. John Doe"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Source</Label>
              <Input
                value={draft.source ?? ""}
                onChange={(e) => setDraft({ ...draft, source: e.target.value })}
                placeholder="e.g. Referral"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Email</Label>
              <Input
                type="email"
                value={draft.email ?? ""}
                onChange={(e) => setDraft({ ...draft, email: e.target.value })}
                placeholder="e.g. contact@company.com"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Phone</Label>
              <Input
                value={draft.phone ?? ""}
                onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
                placeholder="e.g. +880 17XX-XXXXXX"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Estimated Value</Label>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={String(draft.estimatedValue)}
                onChange={(e) =>
                  setDraft({ ...draft, estimatedValue: Number(e.target.value) || 0 })
                }
                placeholder="e.g. 120000"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Currency</Label>
              <Select
                value={draft.currency}
                onValueChange={(v) => setDraft({ ...draft, currency: v })}
              >
                <SelectTrigger className="cursor-pointer">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="BDT">BDT (৳)</SelectItem>
                  <SelectItem value="USD">USD ($)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Pipeline Stage</Label>
            <Select
              value={draft.stage}
              onValueChange={(v) => setDraft({ ...draft, stage: v as LeadStage })}
            >
              <SelectTrigger className="cursor-pointer">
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
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Notes</Label>
            <Textarea
              rows={3}
              value={draft.notes ?? ""}
              onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
              placeholder="Meeting notes, timeline, or requirements..."
            />
          </div>

          <DialogFooter className="gap-2 sm:justify-between pt-2">
            <Button
              type="button"
              variant="destructive"
              onClick={() => setConfirmDeleteOpen(true)}
              disabled={saving}
              className="cursor-pointer"
            >
              <Trash2 className="h-4 w-4 mr-1.5" /> Delete
            </Button>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setConfirmConvertOpen(true)}
                disabled={saving}
                className="cursor-pointer"
              >
                <UserPlus className="h-4 w-4 mr-1.5" /> Convert to Client
              </Button>
              <Button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="cursor-pointer"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
                ) : (
                  <Save className="h-4 w-4 mr-1.5" />
                )}
                Save
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmConvertOpen} onOpenChange={setConfirmConvertOpen}>
        <AlertDialogContent className="p-5 space-y-3">
          <AlertDialogHeader>
            <AlertDialogTitle>Convert &ldquo;{draft.companyName}&rdquo; to Client?</AlertDialogTitle>
            <AlertDialogDescription>
              This atomically creates a new active Client record from this lead and moves the lead stage to WON.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="cursor-pointer">Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleConvert} disabled={saving} className="cursor-pointer">
              {saving && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}
              Convert to Client
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmDeleteOpen} onOpenChange={setConfirmDeleteOpen}>
        <AlertDialogContent className="p-5 space-y-3">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Lead &ldquo;{draft.title}&rdquo;?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the lead from your sales pipeline.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="cursor-pointer">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={saving}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90 cursor-pointer"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}
              Delete Lead
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
