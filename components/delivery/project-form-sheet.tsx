"use client";

import * as React from "react";
import { ProjectCategory, ProjectStatus } from "@prisma/client";
import { toast } from "sonner";
import {
  createProject,
  updateProject,
  type ProjectDto,
} from "@/app/actions/projects";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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

const CATEGORY_LABELS: Record<ProjectCategory, string> = {
  MERN: "MERN / Full-Stack JS",
  LARAVEL_PHP: "Laravel / PHP",
  WORDPRESS: "WordPress",
  UI_UX: "UI / UX Design",
  TECHNICAL_SEO: "Technical SEO",
  GEO: "GEO Optimization",
  AEO: "AEO Optimization",
  SCHEMA_AUDIT: "Schema Audit",
  OTHER: "Other / Custom",
};

interface ProjectFormSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: ProjectDto | null;
  clients: Array<{ id: string; companyName: string }>;
  staffOptions: Array<{ id: string; name: string; email: string }>;
  onSaved: () => void;
}

export function ProjectFormSheet({
  open,
  onOpenChange,
  editing,
  clients,
  staffOptions,
  onSaved,
}: ProjectFormSheetProps) {
  const [name, setName] = React.useState("");
  const [clientId, setClientId] = React.useState("__NONE__");
  const [category, setCategory] = React.useState<ProjectCategory>(ProjectCategory.LARAVEL_PHP);
  const [status, setStatus] = React.useState<ProjectStatus>(ProjectStatus.ACTIVE);
  const [budget, setBudget] = React.useState("0");
  const [currency, setCurrency] = React.useState("BDT");
  const [progress, setProgress] = React.useState("0");
  const [deadline, setDeadline] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [teamMembers, setTeamMembers] = React.useState<string[]>([]);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    if (editing) {
      setName(editing.name);
      setClientId(editing.clientId ?? "__NONE__");
      setCategory(editing.category);
      setStatus(editing.status);
      setBudget(String(editing.budget));
      setCurrency(editing.currency || "BDT");
      setProgress(String(editing.progress));
      setDeadline(editing.deadline ?? "");
      setDescription(editing.description ?? "");
      setTeamMembers(editing.teamMembers);
    } else {
      setName("");
      setClientId("__NONE__");
      setCategory(ProjectCategory.LARAVEL_PHP);
      setStatus(ProjectStatus.ACTIVE);
      setBudget("0");
      setCurrency("BDT");
      setProgress("0");
      setDeadline("");
      setDescription("");
      setTeamMembers([]);
    }
  }, [open, editing]);

  const toggleMember = (memberName: string, checked: boolean) => {
    setTeamMembers((prev) =>
      checked
        ? Array.from(new Set([...prev, memberName]))
        : prev.filter((m) => m !== memberName)
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        clientId: clientId === "__NONE__" ? null : clientId,
        name: name.trim(),
        description: description.trim() || null,
        category,
        status,
        budget: Number.parseFloat(budget) || 0,
        currency,
        progress: Math.min(100, Math.max(0, Number.parseInt(progress, 10) || 0)),
        deadline: deadline || null,
        teamMembers,
      };
      const res = editing
        ? await updateProject({ ...payload, id: editing.id })
        : await createProject(payload);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(editing ? "Project updated" : "Project created");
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
            <SheetTitle>{editing ? "Edit Project" : "New Project"}</SheetTitle>
            <SheetDescription>
              Configure client engagement details, delivery category, budget, and timeline.
            </SheetDescription>
          </SheetHeader>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto p-6 pt-3 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="proj-name">Project Name</Label>
              <Input
                id="proj-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. CIS School ERP v2"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="proj-client">Client</Label>
                <Select value={clientId} onValueChange={setClientId}>
                  <SelectTrigger id="proj-client">
                    <SelectValue placeholder="Select client" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__NONE__">Internal / Unassigned</SelectItem>
                    {clients.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.companyName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="proj-category">Category</Label>
                <Select
                  value={category}
                  onValueChange={(v) => setCategory(v as ProjectCategory)}
                >
                  <SelectTrigger id="proj-category">
                    <SelectValue placeholder="Select category" />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(CATEGORY_LABELS) as ProjectCategory[]).map((key) => (
                      <SelectItem key={key} value={key}>
                        {CATEGORY_LABELS[key]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="proj-status">Status</Label>
                <Select
                  value={status}
                  onValueChange={(v) => setStatus(v as ProjectStatus)}
                >
                  <SelectTrigger id="proj-status">
                    <SelectValue placeholder="Select status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ProjectStatus.PLANNING}>Planning</SelectItem>
                    <SelectItem value={ProjectStatus.ACTIVE}>Active</SelectItem>
                    <SelectItem value={ProjectStatus.ON_HOLD}>On Hold</SelectItem>
                    <SelectItem value={ProjectStatus.COMPLETED}>Completed</SelectItem>
                    <SelectItem value={ProjectStatus.CANCELLED}>Cancelled</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Target Deadline</Label>
                <FlatDatePicker
                  date={deadline}
                  onChange={setDeadline}
                  placeholder="Select deadline"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="proj-budget">Budget & Currency</Label>
                <div className="flex gap-2">
                  <Input
                    id="proj-budget"
                    type="number"
                    step="0.01"
                    min="0"
                    value={budget}
                    onChange={(e) => setBudget(e.target.value)}
                    placeholder="e.g. 250000"
                    className="flex-1"
                  />
                  <Select value={currency} onValueChange={setCurrency}>
                    <SelectTrigger className="w-24">
                      <SelectValue placeholder="BDT" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="BDT">BDT</SelectItem>
                      <SelectItem value="USD">USD</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="proj-progress">Completion Progress (%)</Label>
                <Input
                  id="proj-progress"
                  type="number"
                  min="0"
                  max="100"
                  value={progress}
                  onChange={(e) => setProgress(e.target.value)}
                  placeholder="e.g. 45"
                />
              </div>
            </div>

            {staffOptions.length > 0 && (
              <div className="space-y-1.5">
                <Label>Assigned Team Members</Label>
                <div className="grid grid-cols-2 gap-2 rounded-lg border border-border/50 bg-muted/20 p-3 max-h-40 overflow-y-auto">
                  {staffOptions.map((s) => (
                    <label
                      key={s.id}
                      className="flex items-center gap-2 text-xs cursor-pointer truncate"
                    >
                      <Checkbox
                        checked={teamMembers.includes(s.name)}
                        onCheckedChange={(c) => toggleMember(s.name, Boolean(c))}
                      />
                      <span className="truncate">{s.name}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="proj-desc">Scope & Notes</Label>
              <Textarea
                id="proj-desc"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g. Core deliverables, architecture stack, client milestones..."
              />
            </div>
          </div>

          <div className="py-3.5 px-6 border-t border-primary/15 shrink-0 bg-muted/20 backdrop-blur-sm">
            <SheetFooter>
              <Button type="submit" className="w-full" disabled={saving}>
                {saving ? "Saving..." : editing ? "Save Project Changes" : "Create Project"}
              </Button>
            </SheetFooter>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
