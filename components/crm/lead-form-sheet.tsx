"use client";

import { useState } from "react";
import type { LeadStage } from "@prisma/client";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { createLead } from "@/app/actions/leads";
import { Button } from "@/components/ui/button";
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
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";

export const LEAD_STAGES: ReadonlyArray<{ id: LeadStage; label: string; tone: string }> = [
  { id: "NEW_INQUIRY", label: "New Inquiry", tone: "border-l-chart-1" },
  { id: "MEETING_SCHEDULED", label: "Meeting Scheduled", tone: "border-l-chart-2" },
  { id: "PROPOSAL_SENT", label: "Proposal Sent", tone: "border-l-chart-3" },
  { id: "NEGOTIATION", label: "Negotiation", tone: "border-l-chart-4" },
  { id: "WON", label: "Won", tone: "border-l-emerald-500" },
  { id: "LOST", label: "Lost", tone: "border-l-rose-500" },
];

interface LeadFormSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => Promise<void>;
}

export function LeadFormSheet({ open, onOpenChange, onCreated }: LeadFormSheetProps) {
  const [submitting, setSubmitting] = useState(false);
  const [title, setTitle] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [contactPerson, setContactPerson] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [source, setSource] = useState("");
  const [stage, setStage] = useState<LeadStage>("NEW_INQUIRY");
  const [estimatedValue, setEstimatedValue] = useState("");
  const [currency, setCurrency] = useState("BDT");
  const [notes, setNotes] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    const res = await createLead({
      title,
      companyName,
      contactPerson,
      email,
      phone,
      source,
      stage,
      estimatedValue: Number(estimatedValue) || 0,
      currency,
      notes,
    });
    setSubmitting(false);

    if (!res.ok) {
      toast.error(res.error);
      return;
    }

    toast.success("Lead added to pipeline.");
    setTitle("");
    setCompanyName("");
    setContactPerson("");
    setEmail("");
    setPhone("");
    setSource("");
    setStage("NEW_INQUIRY");
    setEstimatedValue("");
    setCurrency("BDT");
    setNotes("");
    onOpenChange(false);
    await onCreated();
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex flex-col h-full p-0 w-full sm:max-w-lg">
        <div className="py-3 px-6 border-b border-border/40 shrink-0">
          <SheetHeader>
            <SheetTitle>New Lead</SheetTitle>
            <SheetDescription>Capture a fresh sales opportunity in the pipeline.</SheetDescription>
          </SheetHeader>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto p-6 pt-3 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="lead-title">Opportunity Title</Label>
              <Input
                id="lead-title"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Custom School Management SaaS"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="lead-company">Company / Organization</Label>
                <Input
                  id="lead-company"
                  required
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="e.g. Acme Academy"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="lead-contact">Contact Person</Label>
                <Input
                  id="lead-contact"
                  value={contactPerson}
                  onChange={(e) => setContactPerson(e.target.value)}
                  placeholder="e.g. Mahmudul Hasan"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="lead-email">Email</Label>
                <Input
                  id="lead-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="e.g. contact@company.com"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="lead-phone">Phone</Label>
                <Input
                  id="lead-phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="e.g. +880 17XX-XXXXXX"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="lead-val">Estimated Value</Label>
                <Input
                  id="lead-val"
                  type="number"
                  min="0"
                  step="0.01"
                  value={estimatedValue}
                  onChange={(e) => setEstimatedValue(e.target.value)}
                  placeholder="e.g. 150000"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Currency</Label>
                <Select value={currency} onValueChange={setCurrency}>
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Initial Stage</Label>
                <Select value={stage} onValueChange={(v) => setStage(v as LeadStage)}>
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
              <div className="space-y-1.5">
                <Label htmlFor="lead-source">Source</Label>
                <Input
                  id="lead-source"
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                  placeholder="e.g. Referral, LinkedIn, Facebook"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="lead-notes">Notes</Label>
              <Textarea
                id="lead-notes"
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Needs bilingual student portal and bKash fee collection..."
              />
            </div>
          </div>

          <div className="py-3 px-6 border-t border-border shrink-0 bg-card/50">
            <SheetFooter className="mt-0">
              <Button type="submit" disabled={submitting} className="w-full cursor-pointer">
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <Plus className="h-4 w-4 mr-2" />
                )}
                Create Lead
              </Button>
            </SheetFooter>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
