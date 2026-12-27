"use client";

import * as React from "react";
import { TicketPriority, TicketStatus } from "@prisma/client";
import {
  LifeBuoy,
  MessageSquare,
  Paperclip,
  Plus,
  Send,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  addPortalTicketComment,
  createPortalTicket,
  getPortalTicketDetail,
  listPortalTickets,
  type PortalTicketsPageData,
  type TicketDetailDto,
} from "@/app/actions/tickets";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeroBanner } from "@/components/ui/page-banner";
import { DataPagination, usePagination } from "@/components/ui/pagination-controls";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

interface PortalTicketsViewProps {
  initialData: PortalTicketsPageData;
}

function statusClass(status: TicketStatus): string {
  switch (status) {
    case TicketStatus.OPEN:
      return "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30";
    case TicketStatus.IN_PROGRESS:
      return "bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30";
    case TicketStatus.WAITING_CLIENT:
      return "bg-violet-500/15 text-violet-600 dark:text-violet-400 border-violet-500/30";
    case TicketStatus.RESOLVED:
      return "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30";
    default:
      return "bg-muted text-muted-foreground border-border";
  }
}

export function PortalTicketsView({ initialData }: PortalTicketsViewProps) {
  const [data, setData] = React.useState<PortalTicketsPageData>(initialData);
  const [createOpen, setCreateOpen] = React.useState(false);
  const [subject, setSubject] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [projectId, setProjectId] = React.useState("__NONE__");
  const [priority, setPriority] = React.useState<TicketPriority>(TicketPriority.NORMAL);
  const [attachmentFileId, setAttachmentFileId] = React.useState<string | null>(null);
  const [attachmentName, setAttachmentName] = React.useState<string | null>(null);
  const [uploading, setUploading] = React.useState(false);
  const [creating, setCreating] = React.useState(false);

  const [activeId, setActiveId] = React.useState<string | null>(null);
  const [detail, setDetail] = React.useState<TicketDetailDto | null>(null);
  const [loadingDetail, setLoadingDetail] = React.useState(false);
  const [reply, setReply] = React.useState("");
  const [sendingReply, setSendingReply] = React.useState(false);

  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const refresh = React.useCallback(async () => {
    const res = await listPortalTickets();
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    setData(res.data);
  }, []);

  const loadDetail = React.useCallback(async (ticketId: string) => {
    setLoadingDetail(true);
    try {
      const res = await getPortalTicketDetail(ticketId);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setDetail(res.data);
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  React.useEffect(() => {
    if (activeId) {
      setReply("");
      void loadDetail(activeId);
    } else {
      setDetail(null);
    }
  }, [activeId, loadDetail]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("scope", "TICKET_ATTACHMENT");
      const res = await fetch("/api/files/upload", { method: "POST", body: fd });
      const json = (await res.json()) as {
        id?: string;
        originalName?: string;
        error?: string;
      };
      if (!res.ok || !json.id) {
        toast.error(json.error ?? "Upload failed");
        return;
      }
      setAttachmentFileId(json.id);
      setAttachmentName(json.originalName ?? file.name);
      toast.success("Screenshot / file attached");
    } catch {
      toast.error("Upload failed");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await createPortalTicket({
        subject: subject.trim(),
        description: description.trim(),
        projectId: projectId === "__NONE__" ? null : projectId,
        priority,
        attachmentFileId,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Support ticket submitted");
      setCreateOpen(false);
      setSubject("");
      setDescription("");
      setProjectId("__NONE__");
      setPriority(TicketPriority.NORMAL);
      setAttachmentFileId(null);
      setAttachmentName(null);
      await refresh();
    } finally {
      setCreating(false);
    }
  };

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || !reply.trim()) return;
    setSendingReply(true);
    try {
      const res = await addPortalTicketComment({
        ticketId: detail.id,
        body: reply.trim(),
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setReply("");
      toast.success("Message sent");
      await loadDetail(detail.id);
      await refresh();
    } finally {
      setSendingReply(false);
    }
  };

  const pager = usePagination(data.tickets, 20);
  return (
    <div className="space-y-4">
      <PageHeroBanner
        icon={<LifeBuoy className="h-5 w-5" />}
        title="Support Tickets"
        description="Submit support requests and track live updates from the CodeNext IT engineering team."
        actions={
          <Button
            type="button"
            className="gradient-primary text-primary-foreground shadow-elegant hover:opacity-95 h-10 px-4 rounded-xl font-semibold cursor-pointer"
            onClick={() => setCreateOpen(true)}
          >
            <Plus className="h-4 w-4 mr-1.5" />
            Open Support Ticket
          </Button>
        }
      />

      {data.tickets.length === 0 ? (
        <Card className="bg-card/60 border-border/60 shadow-sm">
          <CardContent className="py-16 text-center space-y-2">
            <LifeBuoy className="h-8 w-8 mx-auto text-muted-foreground/60" />
            <p className="text-sm font-medium">No support tickets yet</p>
            <p className="text-xs text-muted-foreground">
              Need help with a project, hosting, or billing? Open a ticket anytime.
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="hidden md:block">
            <Card className="bg-card/60 border-border/60 shadow-sm overflow-hidden">
              <CardHeader className="py-3.5 px-5 border-b border-border/40">
                <CardTitle className="text-sm font-semibold">
                  Your Tickets ({data.tickets.length})
                </CardTitle>
                <CardDescription className="text-xs">
                  Click any ticket to view conversation history and reply to the CodeNext team.
                </CardDescription>
              </CardHeader>
              <Table>
                <TableHeader className="bg-muted/30">
                  <TableRow>
                    <TableHead className="text-[10px] uppercase tracking-wider font-semibold">
                      Subject
                    </TableHead>
                    <TableHead className="text-[10px] uppercase tracking-wider font-semibold">
                      Project
                    </TableHead>
                    <TableHead className="text-[10px] uppercase tracking-wider font-semibold">
                      Priority
                    </TableHead>
                    <TableHead className="text-[10px] uppercase tracking-wider font-semibold">
                      Status
                    </TableHead>
                    <TableHead className="text-[10px] uppercase tracking-wider font-semibold">
                      Replies
                    </TableHead>
                    <TableHead className="text-[10px] uppercase tracking-wider font-semibold">
                      Updated
                    </TableHead>
                    <TableHead className="text-right text-[10px] uppercase tracking-wider font-semibold">
                      Action
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pager.pageItems.map((t) => (
                    <TableRow
                      key={t.id}
                      onClick={() => setActiveId(t.id)}
                      className="cursor-pointer hover:bg-muted/40 transition-colors"
                    >
                      <TableCell className="font-semibold text-sm">{t.subject}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {t.projectName ?? "General Support"}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-xs">
                          {t.priority}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={cn("text-xs capitalize", statusClass(t.status))}
                        >
                          {t.status.replace(/_/g, " ").toLowerCase()}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs font-mono">
                        <span className="inline-flex items-center gap-1 rounded-full bg-muted/60 px-2 py-0.5">
                          <MessageSquare className="h-3 w-3 text-muted-foreground" />
                          {t.commentCount}
                        </span>
                      </TableCell>
                      <TableCell className="text-xs whitespace-nowrap text-muted-foreground">
                        {formatDate(t.updatedAt)}
                      </TableCell>
                      <TableCell
                        className="text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-7 text-xs"
                          onClick={() => setActiveId(t.id)}
                        >
                          View Thread
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          </div>

          <div className="md:hidden space-y-3">
            {pager.pageItems.map((t) => (
              <Card
                key={t.id}
                className="bg-card/65 border border-border/50 shadow-sm overflow-hidden"
              >
                <CardContent className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold text-sm">{t.subject}</div>
                      <div className="text-xs text-muted-foreground">
                        {t.projectName ?? "General"} • {formatDate(t.updatedAt)}
                      </div>
                    </div>
                    <Badge
                      variant="outline"
                      className={cn("text-[10px]", statusClass(t.status))}
                    >
                      {t.status.replace(/_/g, " ")}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-border/40">
                    <Badge variant="outline" className="text-[10px]">
                      {t.priority}
                    </Badge>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 text-xs"
                      onClick={() => setActiveId(t.id)}
                    >
                      View Thread ({t.commentCount})
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </>
      )}

      <DataPagination
        page={pager.page}
        totalPages={pager.totalPages}
        totalItems={pager.totalItems}
        startIndex={pager.startIndex}
        endIndex={pager.endIndex}
        onPageChange={pager.setPage}
        className="mt-3"
      />

      {/* Create Portal Ticket Sheet */}
      <Sheet open={createOpen} onOpenChange={setCreateOpen}>
        <SheetContent className="flex flex-col h-full p-0 w-full sm:max-w-2xl">
          <div className="relative overflow-hidden py-4 px-6 border-b border-primary/15 bg-gradient-to-br from-primary/[0.08] via-card/90 to-primary-glow/[0.05] shrink-0 pr-14">
            <SheetHeader>
              <SheetTitle>Open Support Ticket</SheetTitle>
              <SheetDescription>
                Describe your issue and optionally attach a screenshot or PDF.
              </SheetDescription>
            </SheetHeader>
          </div>

          <form onSubmit={handleCreate} className="flex flex-col flex-1 min-h-0">
            <div className="flex-1 overflow-y-auto p-[10px] sm:p-4 space-y-[10px] sm:space-y-3.5">
              <SheetSectionCard icon={<LifeBuoy />} title="Ticket Details">
                <div className="space-y-1.5">
                  <Label htmlFor="pt-subject">Subject</Label>
                  <Input
                    id="pt-subject"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="e.g. Unable to export monthly fee report"
                    required
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <Label htmlFor="pt-project">Related Project</Label>
                    <Select value={projectId} onValueChange={setProjectId}>
                      <SelectTrigger id="pt-project">
                        <SelectValue placeholder="Select project" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__NONE__">General Support</SelectItem>
                        {data.projects.map((p) => (
                          <SelectItem key={p.id} value={p.id}>
                            {p.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="pt-priority">Priority</Label>
                    <Select
                      value={priority}
                      onValueChange={(v) => setPriority(v as TicketPriority)}
                    >
                      <SelectTrigger id="pt-priority">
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
              </SheetSectionCard>

              <SheetSectionCard icon={<Paperclip />} title="Description & Attachment">
                <div className="space-y-1.5">
                  <Label htmlFor="pt-desc">Description</Label>
                  <Textarea
                    id="pt-desc"
                    rows={4}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="e.g. Please share what happened, the page URL, and any error message..."
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label>Screenshot / Attachment (Optional)</Label>
                  <Input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,application/pdf"
                    onChange={handleFileUpload}
                    placeholder="Select attachment file"
                    className="hidden"
                  />
                  {attachmentFileId ? (
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 truncate">
                        <Paperclip className="h-3.5 w-3.5 text-primary shrink-0" />
                        <span className="truncate">{attachmentName ?? "Attached file"}</span>
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 text-destructive shrink-0"
                        onClick={() => {
                          setAttachmentFileId(null);
                          setAttachmentName(null);
                        }}
                      >
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="w-full"
                      disabled={uploading}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <Upload className="h-3.5 w-3.5 mr-1.5" />
                      {uploading ? "Uploading..." : "Attach Screenshot or PDF (max 10MB)"}
                    </Button>
                  )}
                </div>
              </SheetSectionCard>
            </div>

            <div className="py-3.5 px-6 border-t border-primary/15 shrink-0 bg-muted/20 backdrop-blur-sm">
              <SheetFooter>
                <Button type="submit" className="w-full" disabled={creating || uploading}>
                  {creating ? "Submitting..." : "Submit Support Ticket"}
                </Button>
              </SheetFooter>
            </div>
          </form>
        </SheetContent>
      </Sheet>

      {/* Portal Ticket Thread Sheet */}
      <Sheet
        open={activeId !== null}
        onOpenChange={(open) => {
          if (!open) setActiveId(null);
        }}
      >
        <SheetContent className="flex flex-col h-full p-0 w-full sm:max-w-2xl">
          <div className="relative overflow-hidden py-4 px-6 border-b border-primary/15 bg-gradient-to-br from-primary/[0.08] via-card/90 to-primary-glow/[0.05] shrink-0 pr-14">
            <SheetHeader>
              <SheetTitle className="pr-6">{detail?.subject ?? "Support Thread"}</SheetTitle>
              <SheetDescription>
                {detail
                  ? `${detail.status.replace(/_/g, " ")} • Opened ${formatDate(detail.createdAt)}`
                  : "Loading..."}
              </SheetDescription>
            </SheetHeader>
          </div>

          <form onSubmit={handleReply} className="flex flex-col flex-1 min-h-0">
            <div className="flex-1 overflow-y-auto p-[10px] sm:p-4 space-y-[10px] sm:space-y-3.5">
              {loadingDetail || !detail ? (
                <SheetSectionCard>
                  <p className="text-sm text-muted-foreground text-center py-8">Loading...</p>
                </SheetSectionCard>
              ) : (
                <>
                  <SheetSectionCard icon={<LifeBuoy />} title="Ticket Summary">
                    {detail.description && (
                      <div className="rounded-xl bg-slate-50/70 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/10 p-3.5 text-sm whitespace-pre-wrap">
                        {detail.description}
                      </div>
                    )}

                    {detail.attachments.length > 0 && (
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
                    )}
                  </SheetSectionCard>

                  <SheetSectionCard icon={<MessageSquare />} title="Conversation">
                    <div className="space-y-2.5">
                      {detail.comments.length === 0 ? (
                        <p className="text-xs text-muted-foreground text-center py-6 border border-dashed border-border/50 rounded-lg">
                          Our team has received your ticket and will reply shortly.
                        </p>
                      ) : (
                        detail.comments.map((c) => (
                          <div
                            key={c.id}
                            className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/50 dark:bg-white/[0.03] p-3.5 space-y-1.5"
                          >
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-semibold">{c.authorName}</span>
                              <span className="text-muted-foreground">
                                {formatDate(c.createdAt)}
                              </span>
                            </div>
                            <p className="text-xs sm:text-sm whitespace-pre-wrap leading-relaxed">
                              {c.body}
                            </p>
                          </div>
                        ))
                      )}
                    </div>
                  </SheetSectionCard>

                  {detail.status !== TicketStatus.CLOSED && (
                    <SheetSectionCard icon={<Send />} title="Follow-Up Reply">
                      <div className="space-y-1.5">
                        <Label htmlFor="pt-reply">Send a Follow-Up</Label>
                        <Textarea
                          id="pt-reply"
                          rows={3}
                          value={reply}
                          onChange={(e) => setReply(e.target.value)}
                          placeholder="Write a message to our support team..."
                        />
                      </div>
                    </SheetSectionCard>
                  )}
                </>
              )}
            </div>

            {detail && detail.status !== TicketStatus.CLOSED && (
              <div className="py-3.5 px-6 border-t border-primary/15 shrink-0 bg-muted/20 backdrop-blur-sm">
                <SheetFooter>
                  <Button
                    type="submit"
                    className="w-full"
                    disabled={sendingReply || !reply.trim()}
                  >
                    <Send className="h-4 w-4 mr-1.5" />
                    {sendingReply ? "Sending..." : "Send Reply"}
                  </Button>
                </SheetFooter>
              </div>
            )}
          </form>
        </SheetContent>
      </Sheet>
    </div>
  );
}
