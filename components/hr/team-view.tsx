"use client";

import { type ComponentType, useMemo, useState } from "react";
import type { EmployeeStatus } from "@prisma/client";
import {
  Banknote,
  Briefcase,
  Calendar,
  Edit,
  Eye,
  Heart,
  LayoutGrid,
  List,
  Loader2,
  Mail,
  MoreVertical,
  Phone,
  Plus,
  Search,
  Shield,
  ShieldAlert,
  Trash2,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeroBanner } from "@/components/ui/page-banner";
import { DataPagination, usePagination } from "@/components/ui/pagination-controls";
import { SearchClearButton } from "@/components/ui/search-clear-button";
import {
  assignEmployeeRoles,
  deleteEmployee,
  listEmployees,
  toggleEmployeeStatus,
  type SerializedEmployee,
  type TeamDirectoryPayload,
} from "@/app/actions/team";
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
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { avatarColor, formatCurrency, formatDate, initials } from "@/lib/format";
import { cn } from "@/lib/utils";
import { EmployeeFormSheet } from "./employee-form-sheet";

interface TeamViewProps {
  initialData: TeamDirectoryPayload;
}

function statusBadgeStyle(status: EmployeeStatus): string {
  switch (status) {
    case "ACTIVE":
      return "bg-emerald-500/10 text-emerald-600 border-emerald-500/20";
    case "ON_LEAVE":
      return "bg-amber-500/10 text-amber-600 border-amber-500/20";
    case "DISABLED":
    case "TERMINATED":
      return "bg-rose-500/10 text-rose-500 border-rose-500/20";
  }
}

export function TeamView({ initialData }: TeamViewProps) {
  const [data, setData] = useState<TeamDirectoryPayload>(initialData);
  const [search, setSearch] = useState("");
  const [deptFilter, setDeptFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");

  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<SerializedEmployee | null>(null);
  const [detailEmp, setDetailEmp] = useState<SerializedEmployee | null>(null);
  const [roleEmp, setRoleEmp] = useState<SerializedEmployee | null>(null);
  const [roleDraftIds, setRoleDraftIds] = useState<string[]>([]);
  const [savingRoles, setSavingRoles] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<SerializedEmployee | null>(null);
  const [deleting, setDeleting] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.employees.filter((e) => {
      if (deptFilter !== "all" && e.department !== deptFilter) return false;
      if (statusFilter !== "all" && e.status !== statusFilter) return false;
      if (!q) return true;
      return (
        e.fullName.toLowerCase().includes(q) ||
        (e.email ?? "").toLowerCase().includes(q) ||
        (e.designation ?? "").toLowerCase().includes(q) ||
        (e.employeeCode ?? "").toLowerCase().includes(q)
      );
    });
  }, [data.employees, deptFilter, statusFilter, search]);

  async function refreshTeam() {
    const res = await listEmployees();
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    setData(res.data);
  }

  async function handleToggleStatus(emp: SerializedEmployee) {
    const next: EmployeeStatus = emp.status === "DISABLED" ? "ACTIVE" : "DISABLED";
    const res = await toggleEmployeeStatus(emp.id, next);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(`${emp.fullName} marked ${next}.`);
    await refreshTeam();
  }

  async function handleSaveRoles() {
    if (!roleEmp) return;
    setSavingRoles(true);
    const res = await assignEmployeeRoles(roleEmp.id, roleDraftIds);
    setSavingRoles(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("Access roles updated.");
    setRoleEmp(null);
    await refreshTeam();
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    const res = await deleteEmployee(deleteTarget.id);
    setDeleting(false);
    setDeleteTarget(null);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    setDetailEmp(null);
    toast.success("Employee deleted.");
    await refreshTeam();
  }

  const deptCount = data.departments.length;

  const pager = usePagination(filtered, 20);
  return (
    <div className="space-y-4">
      <PageHeroBanner
        icon={<Users className="h-5 w-5" />}
        title="Team Directory"
        badge={
          <Badge
            variant="outline"
            className="rounded-full bg-primary/10 text-primary border-primary/20 text-[11px] font-medium px-2.5 py-0.5"
          >
            {data.employees.length} Total
          </Badge>
        }
        description={`${data.employees.length} ${data.employees.length === 1 ? "person" : "people"} across ${deptCount} department${deptCount === 1 ? "" : "s"}.`}
        actions={
          <div className="flex items-center gap-2">
            <div className="hidden md:flex items-center h-10 gap-1 rounded-xl border border-border/60 p-1 bg-background/70 shrink-0">
              <Button
                type="button"
                size="sm"
                variant={viewMode === "grid" ? "secondary" : "ghost"}
                onClick={() => setViewMode("grid")}
                className="h-full px-2.5 rounded-lg cursor-pointer"
                aria-label="Card grid view"
              >
                <LayoutGrid className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                size="sm"
                variant={viewMode === "table" ? "secondary" : "ghost"}
                onClick={() => setViewMode("table")}
                className="h-full px-2.5 rounded-lg cursor-pointer"
                aria-label="Table list view"
              >
                <List className="h-4 w-4" />
              </Button>
            </div>
            {data.isAdmin && (
              <Button
                onClick={() => {
                  setEditing(null);
                  setSheetOpen(true);
                }}
                className="gradient-primary text-primary-foreground shadow-elegant hover:opacity-95 transition-all h-10 px-4 rounded-xl font-semibold cursor-pointer"
              >
                <Plus className="h-4 w-4 mr-1.5" /> Add Employee
              </Button>
            )}
          </div>
        }
      />

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, email, designation, or code..."
            className="h-10 rounded-xl pl-9 pr-9 bg-card/70 border-border/60 shadow-sm"
          />
            {search && <SearchClearButton onClick={() => setSearch("")} />}
        </div>
        <Select value={deptFilter} onValueChange={setDeptFilter}>
          <SelectTrigger className="w-full sm:w-48 cursor-pointer">
            <SelectValue placeholder="All Departments" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Departments</SelectItem>
            {data.departments.map((d) => (
              <SelectItem key={d.name} value={d.name}>
                {d.name} ({d.count})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-full sm:w-40 cursor-pointer">
            <SelectValue placeholder="All Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Status</SelectItem>
            <SelectItem value="ACTIVE">Active</SelectItem>
            <SelectItem value="ON_LEAVE">On Leave</SelectItem>
            <SelectItem value="DISABLED">Disabled</SelectItem>
            <SelectItem value="TERMINATED">Terminated</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {filtered.length === 0 ? (
        <Card className="bg-card/75 border-primary/12 shadow-sm">
          <CardContent className="py-16 text-center text-sm text-muted-foreground">
            No team members match your filters.
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Desktop Table View when selected */}
          {viewMode === "table" && (
            <Card className="hidden md:block bg-card/75 border-primary/12 shadow-sm overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Team Member</TableHead>
                    <TableHead>Department</TableHead>
                    <TableHead>Contact</TableHead>
                    <TableHead>Status</TableHead>
                    {data.isAdmin && <TableHead className="text-right">Base Salary</TableHead>}
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pager.pageItems.map((emp) => (
                    <TableRow key={emp.id} className="cursor-pointer" onClick={() => setDetailEmp(emp)}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <Avatar className={cn("h-9 w-9 border-2 border-background shadow-sm", emp.status === "DISABLED" && "opacity-50")}>
                            {emp.avatarUrl && <AvatarImage src={emp.avatarUrl} className="object-cover" />}
                            <AvatarFallback className={cn("text-white font-semibold", avatarColor(emp.fullName))}>
                              {initials(emp.fullName)}
                            </AvatarFallback>
                          </Avatar>
                          <div>
                            <div className="font-semibold text-sm">{emp.fullName}</div>
                            <div className="text-xs text-muted-foreground">
                              {emp.designation ?? "Team Member"}
                              {emp.employeeCode ? ` · ${emp.employeeCode}` : ""}
                            </div>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary" className="text-xs">
                          {emp.department}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        <div>{emp.email ?? "—"}</div>
                        <div>{emp.phone ?? "—"}</div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className={`text-[10px] ${statusBadgeStyle(emp.status)}`}>
                          {emp.status.replace(/_/g, " ")}
                        </Badge>
                      </TableCell>
                      {data.isAdmin && (
                        <TableCell className="text-right font-semibold text-sm">
                          {emp.baseSalary !== null ? formatCurrency(emp.baseSalary, emp.currency) : "—"}
                        </TableCell>
                      )}
                      <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex justify-end gap-1">
                          {data.isAdmin && (
                            <>
                              <Button
                                size="icon"
                                variant="ghost"
                                onClick={() => {
                                  setEditing(emp);
                                  setSheetOpen(true);
                                }}
                                className="h-8 w-8 cursor-pointer"
                                title="Edit Employee"
                              >
                                <Edit className="h-3.5 w-3.5" />
                              </Button>
                              {emp.userId && (
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  onClick={() => {
                                    setRoleEmp(emp);
                                    setRoleDraftIds(emp.roles.map((r) => r.id));
                                  }}
                                  className="h-8 w-8 cursor-pointer"
                                  title="Manage Roles"
                                >
                                  <Shield className="h-3.5 w-3.5" />
                                </Button>
                              )}
                              <Button
                                size="icon"
                                variant="ghost"
                                onClick={() => setDeleteTarget(emp)}
                                className="h-8 w-8 text-destructive cursor-pointer"
                                title="Delete Employee"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          )}

          {/* Card Grid (always on mobile; default on desktop) */}
          <div
            className={
              viewMode === "table"
                ? "md:hidden space-y-3"
                : "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4"
            }
          >
            {pager.pageItems.map((emp) => (
              <Card
                key={emp.id}
                onClick={() => setDetailEmp(emp)}
                className={cn(
                  "group relative overflow-hidden transition-all duration-300 hover:shadow-lg hover:-translate-y-0.5 bg-card/75 border border-primary/12 hover:border-primary/20 cursor-pointer",
                  emp.status === "DISABLED" && "opacity-75"
                )}
              >
                <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity z-10">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild onClick={(ev) => ev.stopPropagation()}>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 rounded-full bg-background/80 backdrop-blur-sm cursor-pointer"
                        aria-label={`Actions for ${emp.fullName}`}
                      >
                        <MoreVertical className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" onClick={(ev) => ev.stopPropagation()}>
                      <DropdownMenuItem
                        className="cursor-pointer"
                        onClick={() => setDetailEmp(emp)}
                      >
                        <Eye className="h-4 w-4 mr-2" /> View Details
                      </DropdownMenuItem>
                      {data.isAdmin && (
                        <>
                          <DropdownMenuItem
                            className="cursor-pointer"
                            onClick={() => {
                              setEditing(emp);
                              setSheetOpen(true);
                            }}
                          >
                            <Edit className="h-4 w-4 mr-2" /> Edit Employee
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            className={cn(
                              "cursor-pointer",
                              emp.status === "DISABLED" ? "text-green-600 focus:text-green-600" : "text-orange-600 focus:text-orange-600"
                            )}
                            onClick={() => void handleToggleStatus(emp)}
                          >
                            <ShieldAlert className="h-4 w-4 mr-2" />
                            {emp.status === "DISABLED" ? "Enable Account" : "Disable Account"}
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            className="cursor-pointer"
                            onClick={() => {
                              if (!emp.userId) {
                                toast.error("This employee isn't linked to a login user account yet.");
                                return;
                              }
                              setRoleEmp(emp);
                              setRoleDraftIds(emp.roles.map((r) => r.id));
                            }}
                          >
                            <Shield className="h-4 w-4 mr-2" /> Manage Access
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            className="text-destructive focus:text-destructive cursor-pointer"
                            onClick={() => setDeleteTarget(emp)}
                          >
                            <Trash2 className="h-4 w-4 mr-2" /> Delete
                          </DropdownMenuItem>
                        </>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>

                <CardHeader className="pb-3">
                  <div className="flex items-start gap-3">
                    <Avatar
                      className={cn(
                        "h-12 w-12 border-2 border-background shadow-sm shrink-0",
                        emp.status === "DISABLED" && "opacity-60"
                      )}
                    >
                      {emp.avatarUrl && <AvatarImage src={emp.avatarUrl} className="object-cover" />}
                      <AvatarFallback className={cn("text-white font-semibold", avatarColor(emp.fullName))}>
                        {initials(emp.fullName)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 flex-1 pr-6">
                      <CardTitle className="text-base truncate group-hover:text-primary transition-colors">
                        {emp.fullName}
                      </CardTitle>
                      <CardDescription className="text-xs truncate font-medium">
                        {emp.designation ?? "Team Member"}
                      </CardDescription>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                        <Badge variant="secondary" className="text-[10px] h-5">
                          {emp.department}
                        </Badge>
                        {emp.status === "DISABLED" && (
                          <Badge variant="destructive" className="text-[10px] h-5 uppercase">
                            Disabled
                          </Badge>
                        )}
                        {emp.status !== "ACTIVE" && emp.status !== "DISABLED" && (
                          <Badge
                            variant="outline"
                            className={cn("text-[10px] h-5 uppercase", statusBadgeStyle(emp.status))}
                          >
                            {emp.status.replace(/_/g, " ")}
                          </Badge>
                        )}
                      </div>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-2 text-xs text-muted-foreground">
                  <div className="flex items-center gap-2 truncate">
                    <Mail className="h-3.5 w-3.5 shrink-0 text-primary/60" />
                    <span className="truncate">{emp.email ?? "No email"}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Phone className="h-3.5 w-3.5 shrink-0 text-primary/60" />
                    <span>{emp.phone ?? "No phone"}</span>
                  </div>
                  <div className="flex items-center gap-2 truncate">
                    <Heart className="h-3.5 w-3.5 shrink-0 text-destructive/60" />
                    <span className="truncate">
                      {emp.bloodGroup || "—"} · joined {formatDate(emp.joinedAt)}
                    </span>
                  </div>
                  <div className="pt-2 mt-2 border-t flex items-center justify-between text-foreground font-semibold">
                    {data.isAdmin && emp.baseSalary !== null ? (
                      <span>{formatCurrency(emp.baseSalary, emp.currency)}/mo</span>
                    ) : (
                      <span className="text-muted-foreground font-normal">Team Member</span>
                    )}
                    <span className="text-[10px] text-muted-foreground font-normal bg-muted px-1.5 py-0.5 rounded">
                      ID: {emp.employeeCode || emp.id.slice(0, 8)}
                    </span>
                  </div>
                </CardContent>
              </Card>
            ))}
          <DataPagination
            page={pager.page}
            totalPages={pager.totalPages}
            totalItems={pager.totalItems}
            startIndex={pager.startIndex}
            endIndex={pager.endIndex}
            onPageChange={pager.setPage}
            className="mt-3"
          />
          </div>
        </>
      )}

      {/* Employee Detail Modal */}
      <Dialog open={Boolean(detailEmp)} onOpenChange={(o) => !o && setDetailEmp(null)}>
        <DialogContent className="sm:max-w-[500px] p-5 space-y-3">
          {detailEmp && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-4 mb-1">
                  <Avatar
                    className={cn(
                      "h-16 w-16 border-4 border-muted shrink-0",
                      detailEmp.status === "DISABLED" && "opacity-50"
                    )}
                  >
                    {detailEmp.avatarUrl && (
                      <AvatarImage src={detailEmp.avatarUrl} className="object-cover" />
                    )}
                    <AvatarFallback
                      className={cn("text-xl text-white font-semibold", avatarColor(detailEmp.fullName))}
                    >
                      {initials(detailEmp.fullName)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <DialogTitle className="text-2xl truncate">{detailEmp.fullName}</DialogTitle>
                      {detailEmp.status === "DISABLED" && (
                        <Badge variant="destructive" className="uppercase">
                          DISABLED
                        </Badge>
                      )}
                    </div>
                    <DialogDescription className="text-base font-medium text-primary">
                      {detailEmp.designation ?? "Team Member"}
                    </DialogDescription>
                  </div>
                </div>
              </DialogHeader>

              <div className="grid grid-cols-2 gap-5 py-3">
                <InfoItem icon={Mail} label="Email Address" value={detailEmp.email ?? "—"} />
                <InfoItem icon={Phone} label="Phone Number" value={detailEmp.phone ?? "—"} />
                <InfoItem icon={Briefcase} label="Department" value={detailEmp.department} />
                <InfoItem icon={Calendar} label="Joining Date" value={formatDate(detailEmp.joinedAt)} />
                <InfoItem icon={Heart} label="Blood Group" value={detailEmp.bloodGroup ?? "—"} />
                <InfoItem icon={ShieldAlert} label="Emergency Contact" value={detailEmp.emergencyContact ?? "—"} />
                {data.isAdmin && detailEmp.baseSalary !== null && (
                  <InfoItem
                    icon={Banknote}
                    label="Base Salary"
                    value={formatCurrency(detailEmp.baseSalary, detailEmp.currency)}
                  />
                )}
                <InfoItem
                  icon={Search}
                  label="Employee ID"
                  value={detailEmp.employeeCode || detailEmp.id.slice(0, 8)}
                />
              </div>

              {detailEmp.roles.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1 border-t border-border/40">
                  {detailEmp.roles.map((r) => (
                    <Badge key={r.id} variant="secondary" className="text-xs">
                      {r.name}
                    </Badge>
                  ))}
                </div>
              )}

              <DialogFooter className="gap-2 pt-3 border-t border-border/40 flex-wrap sm:justify-between">
                {data.isAdmin ? (
                  <>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void handleToggleStatus(detailEmp)}
                        className="cursor-pointer"
                      >
                        {detailEmp.status === "DISABLED" ? "Enable" : "Disable"}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="destructive"
                        onClick={() => setDeleteTarget(detailEmp)}
                        className="cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5 mr-1" /> Delete
                      </Button>
                    </div>
                    <div className="flex gap-2">
                      {detailEmp.userId && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            const emp = detailEmp;
                            setDetailEmp(null);
                            setRoleEmp(emp);
                            setRoleDraftIds(emp.roles.map((r) => r.id));
                          }}
                          className="cursor-pointer"
                        >
                          <Shield className="h-3.5 w-3.5 mr-1" /> Access
                        </Button>
                      )}
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                          const emp = detailEmp;
                          setDetailEmp(null);
                          setEditing(emp);
                          setSheetOpen(true);
                        }}
                        className="cursor-pointer"
                      >
                        <Edit className="h-3.5 w-3.5 mr-1.5" /> Edit Details
                      </Button>
                    </div>
                  </>
                ) : (
                  <Button variant="outline" onClick={() => setDetailEmp(null)} className="cursor-pointer">
                    Close
                  </Button>
                )}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Dynamic Roles Assignment Modal */}
      <Dialog open={Boolean(roleEmp)} onOpenChange={(o) => !o && setRoleEmp(null)}>
        <DialogContent className="sm:max-w-md p-5 space-y-3">
          <DialogHeader>
            <DialogTitle>Manage Access: {roleEmp?.fullName}</DialogTitle>
            <DialogDescription>
              Grant or remove administrative and custom RBAC roles for this team member.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2.5 py-2">
            {data.allRoles
              .filter((r) => data.isSuperAdmin || r.slug !== "super_admin")
              .map((role) => {
                const selected = roleDraftIds.includes(role.id);
                return (
                  <div
                    key={role.id}
                    className="flex items-center justify-between p-3 border rounded-xl bg-muted/15"
                  >
                    <div>
                      <div className="font-medium text-sm">{role.name}</div>
                      <div className="text-[10px] text-muted-foreground font-mono">{role.slug}</div>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant={selected ? "destructive" : "default"}
                      onClick={() =>
                        setRoleDraftIds((prev) =>
                          prev.includes(role.id)
                            ? prev.filter((id) => id !== role.id)
                            : [...prev, role.id]
                        )
                      }
                      className="cursor-pointer min-w-[76px]"
                    >
                      {selected ? "Revoke" : "Grant"}
                    </Button>
                  </div>
                );
              })}
          </div>
          <DialogFooter className="pt-2 border-t border-border/40">
            <Button variant="outline" onClick={() => setRoleEmp(null)} className="cursor-pointer">
              Cancel
            </Button>
            <Button onClick={handleSaveRoles} disabled={savingRoles} className="cursor-pointer">
              {savingRoles && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}
              Save Roles
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {data.isAdmin && (
        <EmployeeFormSheet
          open={sheetOpen}
          onOpenChange={setSheetOpen}
          editing={editing}
          allEmployees={data.employees}
          availableUsers={data.availableUsers}
          onSaved={refreshTeam}
        />
      )}

      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent className="p-5 space-y-3">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Employee &ldquo;{deleteTarget?.fullName}&rdquo;?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes the HR employee profile and its associated attendance, leave, and salary records. Their login user account will remain intact.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="cursor-pointer">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDelete}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90 cursor-pointer"
            >
              {deleting && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}
              Delete Employee
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

interface InfoItemProps {
  icon: ComponentType<{ className?: string }>;
  label: string;
  value: string;
}

function InfoItem({ icon: Icon, label, value }: InfoItemProps) {
  return (
    <div className="space-y-1 min-w-0">
      <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        <Icon className="h-3 w-3 shrink-0" /> {label}
      </div>
      <div className="text-sm font-medium truncate">{value || "N/A"}</div>
    </div>
  );
}
