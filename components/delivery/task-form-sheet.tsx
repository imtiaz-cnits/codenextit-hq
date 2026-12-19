"use client";

import * as React from "react";
import { TaskPriority, TaskStatus } from "@prisma/client";
import { toast } from "sonner";
import { createTask, updateTask, type TaskDto } from "@/app/actions/tasks";
import { Button } from "@/components/ui/button";
import { FlatDatePicker } from "@/components/ui/flat-date-picker";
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

interface TaskFormSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: TaskDto | null;
  projects: Array<{ id: string; name: string; clientName: string | null }>;
  staffOptions: Array<{ id: string; name: string; email: string }>;
  defaultProjectId?: string | null;
  onSaved: () => void;
}

export function TaskFormSheet({
  open,
  onOpenChange,
  editing,
  projects,
  staffOptions,
  defaultProjectId,
  onSaved,
}: TaskFormSheetProps) {
  const [title, setTitle] = React.useState("");
  const [projectId, setProjectId] = React.useState("");
  const [assigneeId, setAssigneeId] = React.useState("__UNASSIGNED__");
  const [status, setStatus] = React.useState<TaskStatus>(TaskStatus.TODO);
  const [priority, setPriority] = React.useState<TaskPriority>(TaskPriority.NORMAL);
  const [dueDate, setDueDate] = React.useState("");
  const [tagsText, setTagsText] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    if (editing) {
      setTitle(editing.title);
      setProjectId(editing.projectId);
      setAssigneeId(editing.assigneeId ?? "__UNASSIGNED__");
      setStatus(editing.status);
      setPriority(editing.priority);
      setDueDate(editing.dueDate ?? "");
      setTagsText(editing.tags.join(", "));
      setDescription(editing.description ?? "");
    } else {
      setTitle("");
      setProjectId(defaultProjectId ?? projects[0]?.id ?? "");
      setAssigneeId("__UNASSIGNED__");
      setStatus(TaskStatus.TODO);
      setPriority(TaskPriority.NORMAL);
      setDueDate("");
      setTagsText("");
      setDescription("");
    }
  }, [open, editing, defaultProjectId, projects]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId) {
      toast.error("Please select a project first");
      return;
    }
    setSaving(true);
    try {
      const tags = tagsText
        .split(",")
        .map((t) => t.trim())
        .filter((t) => t.length > 0);

      const payload = {
        projectId,
        assigneeId: assigneeId === "__UNASSIGNED__" ? null : assigneeId,
        title: title.trim(),
        description: description.trim() || null,
        status,
        priority,
        dueDate: dueDate || null,
        tags,
      };

      const res = editing
        ? await updateTask({ ...payload, id: editing.id })
        : await createTask(payload);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(editing ? "Task updated" : "Task created");
      onOpenChange(false);
      onSaved();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex flex-col h-full p-0 w-full sm:max-w-lg">
        <div className="py-3 px-6 border-b border-border/40 shrink-0">
          <SheetHeader>
            <SheetTitle>{editing ? "Edit Task" : "Create Task"}</SheetTitle>
            <SheetDescription>
              Assign work items to a project, set priority, and track progress.
            </SheetDescription>
          </SheetHeader>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto p-6 pt-3 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="task-title">Task Title</Label>
              <Input
                id="task-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Implement bKash payment callback validation"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="task-project">Project</Label>
                <Select value={projectId} onValueChange={setProjectId}>
                  <SelectTrigger id="task-project">
                    <SelectValue placeholder="Select project" />
                  </SelectTrigger>
                  <SelectContent>
                    {projects.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="task-assignee">Assignee</Label>
                <Select value={assigneeId} onValueChange={setAssigneeId}>
                  <SelectTrigger id="task-assignee">
                    <SelectValue placeholder="Select staff member" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__UNASSIGNED__">Unassigned</SelectItem>
                    {staffOptions.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="task-status">Status</Label>
                <Select
                  value={status}
                  onValueChange={(v) => setStatus(v as TaskStatus)}
                >
                  <SelectTrigger id="task-status">
                    <SelectValue placeholder="Select status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={TaskStatus.TODO}>To Do</SelectItem>
                    <SelectItem value={TaskStatus.IN_PROGRESS}>In Progress</SelectItem>
                    <SelectItem value={TaskStatus.QA_TESTING}>QA Testing</SelectItem>
                    <SelectItem value={TaskStatus.CLIENT_REVIEW}>Client Review</SelectItem>
                    <SelectItem value={TaskStatus.DONE}>Done</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="task-priority">Priority</Label>
                <Select
                  value={priority}
                  onValueChange={(v) => setPriority(v as TaskPriority)}
                >
                  <SelectTrigger id="task-priority">
                    <SelectValue placeholder="Select priority" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={TaskPriority.LOW}>Low</SelectItem>
                    <SelectItem value={TaskPriority.NORMAL}>Normal</SelectItem>
                    <SelectItem value={TaskPriority.HIGH}>High</SelectItem>
                    <SelectItem value={TaskPriority.CRITICAL}>Critical</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Due Date</Label>
                <FlatDatePicker
                  date={dueDate}
                  onChange={setDueDate}
                  placeholder="Select due date"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="task-tags">Tags (comma separated)</Label>
                <Input
                  id="task-tags"
                  value={tagsText}
                  onChange={(e) => setTagsText(e.target.value)}
                  placeholder="e.g. backend, billing, urgent"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="task-desc">Description</Label>
              <Textarea
                id="task-desc"
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g. Acceptance criteria, endpoint specs, test scenarios..."
              />
            </div>
          </div>

          <div className="py-3 px-6 border-t border-border shrink-0 bg-card/50">
            <SheetFooter>
              <Button type="submit" className="w-full" disabled={saving}>
                {saving ? "Saving..." : editing ? "Save Task Changes" : "Create Task"}
              </Button>
            </SheetFooter>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
