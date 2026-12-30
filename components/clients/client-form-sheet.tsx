"use client";

import { useEffect, useMemo, useState } from "react";
import { Building2, Loader2, MapPin, Tags } from "lucide-react";
import { toast } from "sonner";
import {
  createClient,
  updateClient,
  type SerializedClientSummary,
} from "@/app/actions/clients";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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

const DEFAULT_CATEGORIES = [
  "education",
  "ecommerce",
  "corporate",
  "healthcare",
  "agency",
  "saas",
] as const;

interface ClientFormSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingClient: SerializedClientSummary | null;
  existingCategories: string[];
  onSaved: () => void;
}

export function ClientFormSheet({
  open,
  onOpenChange,
  editingClient,
  existingCategories,
  onSaved,
}: ClientFormSheetProps) {
  const [name, setName] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [category, setCategory] = useState<string>("corporate");
  const [newCategoryName, setNewCategoryName] = useState("");
  const [status, setStatus] = useState<"active" | "inactive" | "archived">("active");
  const [currency, setCurrency] = useState("BDT");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const customCategories = useMemo(() => {
    const defaults = new Set<string>(DEFAULT_CATEGORIES);
    const unique = new Set<string>();
    for (const c of existingCategories) {
      const normalized = c.trim().toLowerCase();
      if (normalized && !defaults.has(normalized)) {
        unique.add(normalized);
      }
    }
    return Array.from(unique).sort();
  }, [existingCategories]);

  useEffect(() => {
    if (!open) return;
    if (editingClient) {
      setName(editingClient.name);
      setCompanyName(editingClient.companyName);
      setEmail(editingClient.email ?? "");
      setPhone(editingClient.phone ?? "");
      setWhatsapp(editingClient.whatsapp ?? "");
      setCategory(editingClient.category?.trim().toLowerCase() || "corporate");
      setNewCategoryName("");
      const normalizedStatus =
        editingClient.status === "inactive" || editingClient.status === "archived"
          ? editingClient.status
          : "active";
      setStatus(normalizedStatus);
      setCurrency(editingClient.currency || "BDT");
      setAddress(editingClient.address ?? "");
      setNotes(editingClient.notes ?? "");
    } else {
      setName("");
      setCompanyName("");
      setEmail("");
      setPhone("");
      setWhatsapp("");
      setCategory("corporate");
      setNewCategoryName("");
      setStatus("active");
      setCurrency("BDT");
      setAddress("");
      setNotes("");
    }
  }, [open, editingClient]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    let finalCategory: string | null = category;
    if (category === "create_new") {
      const trimmed = newCategoryName.trim();
      if (!trimmed) {
        toast.error("Please enter a name for the new category.");
        return;
      }
      finalCategory = trimmed.toLowerCase().replace(/\s+/g, "_");
    }

    setSubmitting(true);
    try {
      const isLegacyNonBdt =
        Boolean(editingClient) && editingClient!.currency.toUpperCase() !== "BDT";
      const result = editingClient
        ? await updateClient({
            id: editingClient.id,
            name,
            companyName,
            email: email || null,
            phone: phone || null,
            whatsapp: whatsapp || null,
            category: finalCategory,
            status,
            ...(isLegacyNonBdt ? {} : { currency: "BDT" }),
            address: address || null,
            notes: notes || null,
          })
        : await createClient({
            name,
            companyName,
            email: email || null,
            phone: phone || null,
            whatsapp: whatsapp || null,
            category: finalCategory,
            currency: "BDT",
            address: address || null,
            notes: notes || null,
          });

      if (!result.ok) {
        toast.error(result.error);
        return;
      }

      toast.success(editingClient ? "Client updated successfully." : "Client created successfully.");
      onOpenChange(false);
      onSaved();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex flex-col h-full p-0 w-full sm:max-w-2xl">
        <div className="relative overflow-hidden py-4 px-6 border-b border-primary/15 bg-gradient-to-br from-primary/[0.08] via-card/90 to-primary-glow/[0.05] shrink-0 pr-14">
          <SheetHeader>
            <SheetTitle>{editingClient ? "Edit Client" : "Add New Client"}</SheetTitle>
            <SheetDescription>
              {editingClient
                ? "Update client organization details and contact info."
                : "Create a CRM client profile to attach services and invoices."}
            </SheetDescription>
          </SheetHeader>
        </div>

        <form className="flex flex-col flex-1 min-h-0" onSubmit={handleSubmit}>
          <div className="flex-1 overflow-y-auto p-[10px] sm:p-4 space-y-[10px] sm:space-y-3.5">
            <SheetSectionCard icon={<Building2 />} title="Client Identity">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="client-company">Company / Organization *</Label>
                  <Input
                    id="client-company"
                    required
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="e.g. Acme Corporation"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="client-name">Primary Contact Name *</Label>
                  <Input
                    id="client-name"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Tanvir Ahmed"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="client-email">Email Address</Label>
                  <Input
                    id="client-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="e.g. billing@company.com"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="client-phone">Phone Number</Label>
                  <Input
                    id="client-phone"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="e.g. +880 1711-000000"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="client-whatsapp">WhatsApp</Label>
                  <Input
                    id="client-whatsapp"
                    value={whatsapp}
                    onChange={(e) => setWhatsapp(e.target.value)}
                    placeholder="e.g. +880 1711-000000"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="client-currency">Billing Currency</Label>
                  <Input
                    id="client-currency"
                    value={
                      editingClient && editingClient.currency.toUpperCase() !== "BDT"
                        ? `${editingClient.currency} (Legacy — new billing is BDT ৳)`
                        : "BDT (৳ Taka)"
                    }
                    readOnly
                    disabled
                    placeholder="BDT (৳ Taka)"
                  />
                </div>
              </div>
            </SheetSectionCard>

            <SheetSectionCard icon={<Tags />} title="Classification">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="client-category">Category</Label>
                  <Select value={category} onValueChange={setCategory}>
                    <SelectTrigger id="client-category" className="capitalize">
                      <SelectValue placeholder="Select category" />
                    </SelectTrigger>
                    <SelectContent>
                      {DEFAULT_CATEGORIES.map((cat) => (
                        <SelectItem key={cat} value={cat} className="capitalize">
                          {cat.replace(/_/g, " ")}
                        </SelectItem>
                      ))}
                      {customCategories.map((cat) => (
                        <SelectItem key={cat} value={cat} className="capitalize">
                          {cat.replace(/_/g, " ")}
                        </SelectItem>
                      ))}
                      <SelectItem
                        value="create_new"
                        className="font-semibold text-primary cursor-pointer border-t border-border mt-1"
                      >
                        + Create New Category...
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {editingClient && (
                  <div className="space-y-1.5">
                    <Label htmlFor="client-status">Account Status</Label>
                    <Select
                      value={status}
                      onValueChange={(v) => setStatus(v as "active" | "inactive" | "archived")}
                    >
                      <SelectTrigger id="client-status">
                        <SelectValue placeholder="Select status" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="active">Active</SelectItem>
                        <SelectItem value="inactive">Inactive</SelectItem>
                        <SelectItem value="archived">Archived</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>

              {category === "create_new" && (
                <div className="space-y-1.5 bg-primary/5 p-3 rounded-xl border border-primary/10">
                  <Label htmlFor="client-new-category">New Category Name</Label>
                  <Input
                    id="client-new-category"
                    value={newCategoryName}
                    onChange={(e) => setNewCategoryName(e.target.value)}
                    placeholder="e.g. Real Estate or Logistics"
                  />
                </div>
              )}
            </SheetSectionCard>

            <SheetSectionCard icon={<MapPin />} title="Address & Notes">
              <div className="space-y-1.5">
                <Label htmlFor="client-address">Billing Address</Label>
                <Textarea
                  id="client-address"
                  rows={2}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="e.g. House 23, Road 5, Dhanmondi, Dhaka 1205"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="client-notes">Internal Notes</Label>
                <Textarea
                  id="client-notes"
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Prefers monthly invoices sent on the 1st via WhatsApp"
                />
              </div>
            </SheetSectionCard>
          </div>

          <div className="py-3.5 px-6 border-t border-primary/15 shrink-0 bg-muted/20 backdrop-blur-sm">
            <SheetFooter>
              <Button type="submit" className="w-full cursor-pointer" disabled={submitting}>
                {submitting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : editingClient ? (
                  "Save Changes"
                ) : (
                  "Create Client"
                )}
              </Button>
            </SheetFooter>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
