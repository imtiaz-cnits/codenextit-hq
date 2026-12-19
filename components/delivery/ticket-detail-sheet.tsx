"use client";

import * as React from "react";
import { TicketPriority, TicketStatus } from "@prisma/client";
import { Lock, Paperclip, Send } from "lucide-react";
import { toast } from "sonner";
import {
  addStaffTicketComment,
  getTicketDetail,
  updateTicketStatusAndAssignment,
  type TicketDetailDto,
} from "@/app/actions/tickets";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

interface TicketDetailSheetProps {
  ticketId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUpdated: () => void;
}

export function TicketDetailSheet({
  ticketId,
  open,
  onOpenChange,
  onUpdated,
}: TicketDetailSheetProps) {
  const [detail, setDetail] = React.useState<TicketDetailDto | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [reply, setReply] = React.useState("");
  const [isInternal, setIsInternal] = React.useState(false);
  const [sending, setSending] = React.useState(false);

  const loadDetail = React.useCallback(async (id: string) => {
    setLoading(true);
    try {
      const res = await getTicketDetail(id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setDetail(res.data);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (open && ticketId) {
      setReply("");
      setIsInternal(false);
      void loadDetail(ticketId);
    } else if (!open) {
      setDetail(null);
    }
  }, [open, ticketId, loadDetail]);

  const handleStatusChange = async (status: TicketStatus) => {
    if (!detail) return;
    const res = await updateTicketStatusAndAssignment({ id: detail.id, status });
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("Status updated");
    await loadDetail(detail.id);
    onUpdated();
  };

  const handlePriorityChange = async (priority: TicketPriority) => {
    if (!detail) return;
    const res = await updateTicketStatusAndAssignment({ id: detail.id, priority });
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("Priority updated");
    await loadDetail(detail.id);
    onUpdated();
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || !reply.trim()) return;
    setSending(true);
    try {
      const res = await addStaffTicketComment({
        ticketId: detail.id,
        body: reply.trim(),
        isInternal,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setReply("");
      setIsInternal(false);
      toast.success(isInternal ? "Internal note added" : "Reply sent to client");
      await loadDetail(detail.id);
      onUpdated();
    } finally {
      setSending(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex flex-col h-full p-0 w-full sm:max-w-xl">
        <div className="py-3 px-6 border-b border-border/40 shrink-0">
          <SheetHeader>
            <SheetTitle className="pr-6">
              {detail?.subject ?? "Support Ticket"}
            </SheetTitle>
            <SheetDescription>
              {detail
                ? `${detail.clientName ?? "Unlinked Client"}${
                    detail.projectName ? ` • ${detail.projectName}` : ""
                  } • Opened ${formatDate(detail.createdAt)}`
                : "Loading ticket thread..."}
            </SheetDescription>
          </SheetHeader>
        </div>

        <form onSubmit={handleSendReply} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto p-6 pt-3 space-y-4">
            {loading || !detail ? (
              <p className="text-sm text-muted-foreground py-8 text-center">
                Loading ticket details...
              </p>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs">Status</Label>
                    <Select
                      value={detail.status}
                      onValueChange={(v) => void handleStatusChange(v as TicketStatus)}
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue placeholder="Status" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={TicketStatus.OPEN}>Open</SelectItem>
                        <SelectItem value={TicketStatus.IN_PROGRESS}>In Progress</SelectItem>
                        <SelectItem value={TicketStatus.WAITING_CLIENT}>
                          Waiting on Client
                        </SelectItem>
                        <SelectItem value={TicketStatus.RESOLVED}>Resolved</SelectItem>
                        <SelectItem value={TicketStatus.CLOSED}>Closed</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1">
                    <Label className="text-xs">Priority</Label>
                    <Select
                      value={detail.priority}
                      onValueChange={(v) => void handlePriorityChange(v as TicketPriority)}
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue placeholder="Priority" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={TicketPriority.LOW}>Low</SelectItem>
                        <SelectItem value={TicketPriority.NORMAL}>Normal</SelectItem>
                        <SelectItem value={TicketPriority.HIGH}>High</SelectItem>
                        <SelectItem value={TicketPriority.CRITICAL}>Critical</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {detail.description && (
                  <div className="rounded-lg bg-muted/30 border border-border/50 p-3.5 text-sm whitespace-pre-wrap">
                    {detail.description}
                  </div>
                )}

                {detail.attachments.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-muted-foreground">Attachments</div>
                    <div className="flex flex-wrap gap-2">
                      {detail.attachments.map((att) => (
                        <a
                          key={att.id}
                          href={att.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-md border border-border bg-muted/30 px-2.5 py-1 text-xs text-primary hover:underline"
                        >
                          <Paperclip className="h-3.5 w-3.5" />
                          {att.originalName}
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {/* Comment Thread */}
                <div className="space-y-2.5">
                  <div className="text-[10px] uppercase tracking-wider font-bold text-muted-foreground">
                    Conversation ({detail.comments.length})
                  </div>
                  {detail.comments.length === 0 ? (
                    <p className="text-xs text-muted-foreground text-center py-6 border border-dashed border-border/50 rounded-xl">
                      No replies yet. Post a response or internal staff note below.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {detail.comments.map((c) => (
                        <div
                          key={c.id}
                          className={cn(
                            "rounded-xl border p-3.5 space-y-1.5 text-sm",
                            c.isInternal
                              ? "bg-amber-500/10 border-dashed border-amber-500/40"
                              : "bg-card/65 border-border/50 shadow-sm"
                          )}
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-semibold inline-flex items-center gap-1.5">
                              {c.authorName}
                              {c.isInternal ? (
                                <Badge
                                  variant="outline"
                                  className="text-[10px] border-amber-500/40 text-amber-600 dark:text-amber-400"
                                >
                                  <Lock className="h-2.5 w-2.5 mr-1" />
                                  Internal Note
                                </Badge>
                              ) : (
                                <Badge
                                  variant="secondary"
                                  className="text-[10px] font-medium"
                                >
                                  Public Reply
                                </Badge>
                              )}
                            </span>
                            <span className="text-muted-foreground">
                              {formatDate(c.createdAt)}
                            </span>
                          </div>
                          <p className="whitespace-pre-wrap text-xs sm:text-sm text-foreground/90 leading-relaxed">
                            {c.body}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Reply Composer */}
                <div className="space-y-2 pt-2 border-t border-border/40">
                  <Label htmlFor="ticket-reply">Add Reply</Label>
                  <Textarea
                    id="ticket-reply"
                    rows={3}
                    value={reply}
                    onChange={(e) => setReply(e.target.value)}
                    placeholder={
                      isInternal
                        ? "Write an internal staff-only note (hidden from client)..."
                        : "Write a response visible to the client in their portal..."
                    }
                  />
                  <label className="inline-flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                    <Checkbox
                      checked={isInternal}
                      onCheckedChange={(c) => setIsInternal(Boolean(c))}
                    />
                    Mark as Internal Staff Note (never visible in Client Portal)
                  </label>
                </div>
              </>
            )}
          </div>

          <div className="py-3 px-6 border-t border-border shrink-0 bg-card/50">
            <SheetFooter>
              <Button
                type="submit"
                className="w-full"
                disabled={sending || !detail || !reply.trim()}
              >
                <Send className="h-4 w-4 mr-1.5" />
                {sending
                  ? "Posting..."
                  : isInternal
                    ? "Save Internal Note"
                    : "Send Reply to Client"}
              </Button>
            </SheetFooter>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
