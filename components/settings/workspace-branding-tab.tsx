"use client";

import { useRef, useState } from "react";
import { Building2, Loader2, Palette, Save, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import {
  updateWorkspaceSettings,
  type SerializedWorkspaceAdminSettings,
} from "@/app/actions/settings";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { invalidateWorkspaceSettings } from "@/hooks/use-workspace-settings";

interface WorkspaceBrandingTabProps {
  initialSettings: SerializedWorkspaceAdminSettings;
}

const WEEKEND_DAYS = [
  { value: "0", label: "Sunday" },
  { value: "1", label: "Monday" },
  { value: "2", label: "Tuesday" },
  { value: "3", label: "Wednesday" },
  { value: "4", label: "Thursday" },
  { value: "5", label: "Friday" },
  { value: "6", label: "Saturday" },
];

export function WorkspaceBrandingTab({ initialSettings }: WorkspaceBrandingTabProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [form, setForm] = useState(initialSettings);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  async function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toast.error("Logo file must be under 2 MB.");
      return;
    }

    setUploadingLogo(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("scope", "BRANDING");

      const res = await fetch("/api/files/upload", {
        method: "POST",
        body: fd,
        credentials: "include",
      });
      const json = (await res.json()) as { id?: string; url?: string; error?: string };
      if (!res.ok || !json.id || !json.url) {
        toast.error(json.error || "Failed to upload branding logo.");
        return;
      }

      const next = { ...form, logoFileId: json.id, logoUrl: json.url };
      const saveRes = await updateWorkspaceSettings({
        companyName: next.companyName,
        tagline: next.tagline,
        address: next.address,
        email: next.email,
        website: next.website,
        phone: next.phone,
        vatBin: next.vatBin,
        logoFileId: next.logoFileId,
        logoUrl: next.logoUrl,
        primaryColor: next.primaryColor,
        accentColor: next.accentColor,
        footerNote: next.footerNote,
        paymentInstructions: next.paymentInstructions,
        terms: next.terms,
        currencyCode: next.currencyCode,
        vatRate: next.vatRate,
        timezone: next.timezone,
        officeStart: next.officeStart,
        officeEnd: next.officeEnd,
        weekendDay: next.weekendDay,
      });

      if (!saveRes.ok) {
        toast.error(saveRes.error);
        return;
      }

      setForm(next);
      invalidateWorkspaceSettings();
      toast.success("Workspace logo updated.");
    } catch {
      toast.error("Could not upload logo.");
    } finally {
      setUploadingLogo(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function handleRemoveLogo() {
    setSaving(true);
    const res = await updateWorkspaceSettings({
      ...form,
      logoFileId: null,
      logoUrl: null,
    });
    setSaving(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    setForm((prev) => ({ ...prev, logoFileId: null, logoUrl: null }));
    invalidateWorkspaceSettings();
    toast.success("Logo removed.");
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await updateWorkspaceSettings({
      companyName: form.companyName,
      tagline: form.tagline,
      address: form.address,
      email: form.email,
      website: form.website,
      phone: form.phone,
      vatBin: form.vatBin,
      logoFileId: form.logoFileId,
      logoUrl: form.logoUrl,
      primaryColor: form.primaryColor,
      accentColor: form.accentColor,
      footerNote: form.footerNote,
      paymentInstructions: form.paymentInstructions,
      terms: form.terms,
      currencyCode: form.currencyCode,
      vatRate: form.vatRate,
      timezone: form.timezone,
      officeStart: form.officeStart,
      officeEnd: form.officeEnd,
      weekendDay: form.weekendDay,
    });
    setSaving(false);

    if (!res.ok) {
      toast.error(res.error);
      return;
    }

    invalidateWorkspaceSettings();
    toast.success("Workspace & branding preferences saved.");
  }

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="bg-card/45 border-border/50 shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Palette className="h-4 w-4 text-primary" /> Brand Identity & PDFs
            </CardTitle>
            <CardDescription>
              Logo, contact info, and colors shown on Login, Invoices, Quotations, and Receipts.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-4 pb-2">
              <div className="h-20 w-20 rounded-xl border border-border/60 bg-muted/30 flex items-center justify-center overflow-hidden shrink-0 shadow-sm">
                {form.logoUrl ? (
                  <img
                    src={form.logoUrl}
                    alt="Workspace logo"
                    className="h-full w-full object-contain p-1.5"
                  />
                ) : (
                  <Palette className="h-6 w-6 text-muted-foreground" />
                )}
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={uploadingLogo}
                    onClick={() => fileRef.current?.click()}
                    className="cursor-pointer"
                  >
                    {uploadingLogo ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                    ) : (
                      <Upload className="h-3.5 w-3.5 mr-1.5" />
                    )}
                    Upload Logo
                  </Button>
                  {form.logoUrl && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={saving}
                      onClick={handleRemoveLogo}
                      className="text-destructive cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5 mr-1" /> Remove
                    </Button>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  PNG, WebP, or JPG (max 2 MB). Stored securely via v2 Storage Adapter.
                </p>
                <Input
                  ref={fileRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/avif"
                  onChange={handleLogoUpload}
                  className="hidden"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="ws-company">Company Name</Label>
                <Input
                  id="ws-company"
                  required
                  value={form.companyName}
                  onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                  placeholder="e.g. CodeNext IT"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ws-tagline">Tagline</Label>
                <Input
                  id="ws-tagline"
                  value={form.tagline ?? ""}
                  onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                  placeholder="e.g. Software · Cloud · Creative"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ws-address">Office Address</Label>
              <Input
                id="ws-address"
                value={form.address ?? ""}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                placeholder="e.g. House 23, Road 5, Dhanmondi, Dhaka 1205"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="ws-email">Contact Email</Label>
                <Input
                  id="ws-email"
                  type="email"
                  value={form.email ?? ""}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="e.g. info@codenextit.com"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ws-phone">Phone</Label>
                <Input
                  id="ws-phone"
                  value={form.phone ?? ""}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="e.g. +880 17XX-XXXXXX"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="ws-website">Website</Label>
                <Input
                  id="ws-website"
                  value={form.website ?? ""}
                  onChange={(e) => setForm({ ...form, website: e.target.value })}
                  placeholder="e.g. codenextit.com"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ws-vat">VAT / BIN</Label>
                <Input
                  id="ws-vat"
                  value={form.vatBin ?? ""}
                  onChange={(e) => setForm({ ...form, vatBin: e.target.value })}
                  placeholder="e.g. 001234567-0101"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="ws-primary">Primary Hex Color</Label>
                <div className="flex items-center gap-2">
                  <span
                    className="h-9 w-9 rounded-md border border-border shrink-0"
                    style={{ backgroundColor: form.primaryColor }}
                  />
                  <Input
                    id="ws-primary"
                    value={form.primaryColor}
                    onChange={(e) => setForm({ ...form, primaryColor: e.target.value })}
                    placeholder="#4F46E5"
                    className="font-mono"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ws-accent">Accent Hex Color</Label>
                <div className="flex items-center gap-2">
                  <span
                    className="h-9 w-9 rounded-md border border-border shrink-0"
                    style={{ backgroundColor: form.accentColor }}
                  />
                  <Input
                    id="ws-accent"
                    value={form.accentColor}
                    onChange={(e) => setForm({ ...form, accentColor: e.target.value })}
                    placeholder="#16A34A"
                    className="font-mono"
                  />
                </div>
              </div>
            </div>
            {/* Live Brand Band Preview */}
            <div className="rounded-xl border border-border/60 overflow-hidden bg-muted/20">
              <div
                className="px-4 py-3 text-white flex items-center justify-between gap-3"
                style={{ backgroundColor: form.primaryColor || "#4F46E5" }}
              >
                <div className="min-w-0">
                  <div className="font-bold text-sm truncate">
                    {form.companyName || "CodeNext IT"}
                  </div>
                  <div className="text-[11px] opacity-85 truncate">
                    {form.tagline || "Software · Cloud · Creative"}
                  </div>
                </div>
                <span
                  className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full shrink-0"
                  style={{ backgroundColor: form.accentColor || "#16A34A" }}
                >
                  PDF Preview
                </span>
              </div>
              <div className="px-4 py-2 text-[11px] text-muted-foreground flex items-center justify-between">
                <span className="truncate">{form.email || "info@codenextit.com"}</span>
                <span className="font-mono">{form.currencyCode} · VAT {form.vatRate}%</span>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card/45 border-border/50 shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Building2 className="h-4 w-4 text-primary" /> Operations & Document Copy
            </CardTitle>
            <CardDescription>
              Default currency, VAT, office hours, and standard invoice/quotation notes.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Default Currency</Label>
                <Select
                  value={form.currencyCode}
                  onValueChange={(v) => setForm({ ...form, currencyCode: v })}
                >
                  <SelectTrigger className="cursor-pointer">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="BDT">BDT (৳)</SelectItem>
                    <SelectItem value="USD">USD ($)</SelectItem>
                    <SelectItem value="EUR">EUR (€)</SelectItem>
                    <SelectItem value="GBP">GBP (£)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ws-vat-rate">Default VAT Rate (%)</Label>
                <Input
                  id="ws-vat-rate"
                  type="number"
                  step="0.01"
                  min={0}
                  max={100}
                  value={String(form.vatRate)}
                  onChange={(e) => setForm({ ...form, vatRate: Number(e.target.value) || 0 })}
                  placeholder="e.g. 15"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Timezone</Label>
                <Select
                  value={form.timezone}
                  onValueChange={(v) => setForm({ ...form, timezone: v })}
                >
                  <SelectTrigger className="cursor-pointer">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Asia/Dhaka">Asia/Dhaka</SelectItem>
                    <SelectItem value="UTC">UTC</SelectItem>
                    <SelectItem value="America/New_York">America/New_York</SelectItem>
                    <SelectItem value="Europe/London">Europe/London</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Weekly Holiday</Label>
                <Select
                  value={String(form.weekendDay)}
                  onValueChange={(v) => setForm({ ...form, weekendDay: Number(v) })}
                >
                  <SelectTrigger className="cursor-pointer">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {WEEKEND_DAYS.map((d) => (
                      <SelectItem key={d.value} value={d.value}>
                        {d.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="ws-office-start">Office Start (HH:MM)</Label>
                <Input
                  id="ws-office-start"
                  value={form.officeStart}
                  onChange={(e) => setForm({ ...form, officeStart: e.target.value })}
                  placeholder="e.g. 11:00"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ws-office-end">Office End (HH:MM)</Label>
                <Input
                  id="ws-office-end"
                  value={form.officeEnd}
                  onChange={(e) => setForm({ ...form, officeEnd: e.target.value })}
                  placeholder="e.g. 20:00"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ws-footer">PDF Footer Note</Label>
              <Input
                id="ws-footer"
                value={form.footerNote ?? ""}
                onChange={(e) => setForm({ ...form, footerNote: e.target.value })}
                placeholder="e.g. Thank you for your business."
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ws-payment-inst">Payment Instructions (Invoices)</Label>
              <Textarea
                id="ws-payment-inst"
                rows={2}
                value={form.paymentInstructions ?? ""}
                onChange={(e) => setForm({ ...form, paymentInstructions: e.target.value })}
                placeholder="e.g. bKash Merchant: 017XX-XXXXXX | City Bank A/C: 1234567890"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ws-terms">Terms & Conditions (Quotations)</Label>
              <Textarea
                id="ws-terms"
                rows={2}
                value={form.terms ?? ""}
                onChange={(e) => setForm({ ...form, terms: e.target.value })}
                placeholder="e.g. Proposal valid for 30 days. 50% advance upon approval."
              />
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex justify-end">
        <Button
          type="submit"
          disabled={saving}
          className="shadow-elegant gradient-primary cursor-pointer"
        >
          {saving ? (
            <Loader2 className="h-4 w-4 animate-spin mr-2" />
          ) : (
            <Save className="h-4 w-4 mr-2" />
          )}
          Save Workspace &amp; Branding Settings
        </Button>
      </div>
    </form>
  );
}
