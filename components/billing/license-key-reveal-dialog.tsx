"use client";

import { useState } from "react";
import { AlertTriangle, Check, Copy, KeyRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface RevealedLicenseKey {
  appName: string;
  rawKey: string;
  mode: "created" | "rotated";
}

interface LicenseKeyRevealDialogProps {
  revealed: RevealedLicenseKey | null;
  onClose: () => void;
}

export function LicenseKeyRevealDialog({
  revealed,
  onClose,
}: LicenseKeyRevealDialogProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!revealed) return;
    try {
      await navigator.clipboard.writeText(revealed.rawKey);
      setCopied(true);
      toast.success("License key copied to clipboard.");
      setTimeout(() => setCopied(false), 2500);
    } catch {
      toast.error("Failed to copy key. Please select and copy manually.");
    }
  };

  return (
    <Dialog
      open={Boolean(revealed)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-w-lg p-5 space-y-3">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg">
            <KeyRound className="h-5 w-5 text-primary shrink-0" />
            <span>
              {revealed?.mode === "rotated"
                ? "New License Key Generated"
                : "License Key Provisioned"}
            </span>
          </DialogTitle>
          <DialogDescription className="text-xs">
            Copy this key now for <strong>{revealed?.appName}</strong> and add it to the client
            application&apos;s environment config.
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <p>
            <strong>Shown ONCE only:</strong> Only the SHA-256 hash is stored in the database. Once
            you close this window, this plaintext key cannot be retrieved again—you will have to
            rotate it.
          </p>
        </div>

        <div className="rounded-xl border border-border bg-muted/40 p-3 space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Plaintext License Key
          </p>
          <div className="flex items-center gap-2">
            <code className="flex-1 rounded-lg bg-background border border-border/60 px-3 py-2 font-mono text-xs break-all select-all">
              {revealed?.rawKey}
            </code>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="shrink-0 cursor-pointer"
              onClick={() => void handleCopy()}
            >
              {copied ? (
                <>
                  <Check className="mr-1.5 h-3.5 w-3.5 text-emerald-500" /> Copied
                </>
              ) : (
                <>
                  <Copy className="mr-1.5 h-3.5 w-3.5" /> Copy
                </>
              )}
            </Button>
          </div>
        </div>

        <DialogFooter>
          <Button type="button" className="w-full cursor-pointer" onClick={onClose}>
            I Have Saved This Key Safely
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
