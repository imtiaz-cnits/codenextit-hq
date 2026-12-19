"use client";

import { useState } from "react";
import { Copy, Eye, EyeOff, Loader2, RefreshCw, Webhook } from "lucide-react";
import { toast } from "sonner";
import {
  revealTicketWebhookSecret,
  rotateTicketWebhookSecret,
  toggleTicketWebhook,
  type SerializedWorkspaceAdminSettings,
} from "@/app/actions/settings";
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { formatDateTime } from "@/lib/format";

interface WebhooksTabProps {
  initialSettings: SerializedWorkspaceAdminSettings;
}

export function WebhooksTab({ initialSettings }: WebhooksTabProps) {
  const [enabled, setEnabled] = useState(initialSettings.ticketWebhookEnabled);
  const [masked, setMasked] = useState(initialSettings.ticketWebhookSecretMasked);
  const [hasSecret, setHasSecret] = useState(initialSettings.hasTicketWebhookSecret);
  const [revealedSecret, setRevealedSecret] = useState<string | null>(null);
  const [rotatedAt, setRotatedAt] = useState<string | null>(
    initialSettings.ticketWebhookRotatedAt
  );
  const [busyReveal, setBusyReveal] = useState(false);
  const [busyRotate, setBusyRotate] = useState(false);
  const [rotateConfirmOpen, setRotateConfirmOpen] = useState(false);

  const endpointUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/api/public/tickets`
      : "/api/public/tickets";

  async function handleToggle(checked: boolean) {
    setEnabled(checked);
    const res = await toggleTicketWebhook(checked);
    if (!res.ok) {
      setEnabled(!checked);
      toast.error(res.error);
      return;
    }
    toast.success(checked ? "Ticket webhook enabled." : "Ticket webhook disabled.");
  }

  async function handleRevealToggle() {
    if (revealedSecret !== null) {
      setRevealedSecret(null);
      return;
    }
    setBusyReveal(true);
    const res = await revealTicketWebhookSecret();
    setBusyReveal(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    setRevealedSecret(res.data.secret);
  }

  async function confirmRotate() {
    setBusyRotate(true);
    const res = await rotateTicketWebhookSecret();
    setBusyRotate(false);
    setRotateConfirmOpen(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    setHasSecret(true);
    setMasked(res.data.masked);
    setRevealedSecret(res.data.secret);
    setRotatedAt(res.data.rotatedAt);
    toast.success("Webhook secret rotated. Copy and update external clients.");
  }

  function copyValue(value: string, label: string) {
    void navigator.clipboard.writeText(value);
    toast.success(`${label} copied to clipboard.`);
  }

  const curlExample = `curl -X POST ${endpointUrl} \\
  -H "Content-Type: application/json" \\
  -H "X-Webhook-Secret: <YOUR_WEBHOOK_SECRET>" \\
  -d '{
    "subject": "Checkout issue",
    "description": "Error reported on payment step",
    "priority": "high",
    "client_email": "ops@client.com"
  }'`;

  return (
    <>
      <Card className="bg-card/45 border-border/50 shadow-sm max-w-3xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Webhook className="h-4 w-4 text-primary" /> Inbound Ticket Webhook
          </CardTitle>
          <CardDescription>
            Accept support tickets from your marketing website or external apps using a shared secret.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex items-center justify-between rounded-xl border border-border/50 bg-muted/20 p-4">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold">Webhook Status</span>
                <Badge
                  variant="outline"
                  className={
                    enabled
                      ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20 text-[10px]"
                      : "bg-amber-500/10 text-amber-600 border-amber-500/20 text-[10px]"
                  }
                >
                  {enabled ? "Active" : "Paused"}
                </Badge>
              </div>
              <div className="text-xs text-muted-foreground">
                {enabled
                  ? "Active — accepting authenticated POST payloads."
                  : "Disabled — returning 403 to external callers."}
              </div>
            </div>
            <Switch
              checked={enabled}
              onCheckedChange={handleToggle}
              aria-label="Toggle ticket webhook"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="webhook-endpoint">Endpoint URL</Label>
            <div className="flex gap-2">
              <Input
                id="webhook-endpoint"
                readOnly
                value={endpointUrl}
                placeholder="https://hq.codenextit.com/api/public/tickets"
                className="font-mono text-xs"
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => copyValue(endpointUrl, "Endpoint URL")}
                className="cursor-pointer shrink-0"
              >
                <Copy className="h-4 w-4" />
              </Button>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="webhook-secret">Shared Secret</Label>
              {rotatedAt && (
                <span className="text-[11px] text-muted-foreground">
                  Rotated {formatDateTime(rotatedAt)}
                </span>
              )}
            </div>
            <div className="flex flex-wrap sm:flex-nowrap gap-2">
              <Input
                id="webhook-secret"
                readOnly
                value={
                  revealedSecret !== null
                    ? revealedSecret
                    : hasSecret
                      ? masked
                      : ""
                }
                placeholder="No secret generated yet — click Rotate to generate"
                className="font-mono text-xs"
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                disabled={!hasSecret || busyReveal}
                onClick={handleRevealToggle}
                className="cursor-pointer shrink-0"
                title={revealedSecret !== null ? "Mask secret" : "Reveal secret"}
              >
                {busyReveal ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : revealedSecret !== null ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                disabled={!revealedSecret}
                onClick={() => revealedSecret && copyValue(revealedSecret, "Webhook secret")}
                className="cursor-pointer shrink-0"
                title="Copy revealed secret"
              >
                <Copy className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={busyRotate}
                onClick={() => setRotateConfirmOpen(true)}
                className="cursor-pointer shrink-0"
              >
                {busyRotate ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
                ) : (
                  <RefreshCw className="h-4 w-4 mr-1.5" />
                )}
                Rotate
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Pass this secret in the <code className="px-1 rounded bg-muted">X-Webhook-Secret</code> request header.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label>Sample cURL Request</Label>
            <pre className="rounded-xl border border-border/50 bg-muted/40 p-3 text-[11px] font-mono overflow-x-auto whitespace-pre">
              {curlExample}
            </pre>
          </div>
        </CardContent>
      </Card>

      <AlertDialog open={rotateConfirmOpen} onOpenChange={setRotateConfirmOpen}>
        <AlertDialogContent className="p-5 rounded-2xl space-y-3">
          <AlertDialogHeader>
            <AlertDialogTitle>Rotate Ticket Webhook Secret?</AlertDialogTitle>
            <AlertDialogDescription>
              Generating a new secret immediately invalidates the old one. External integrations must be updated with the new secret.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="cursor-pointer">Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmRotate} className="cursor-pointer">
              Rotate Secret
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
