"use client";

import { useState, useMemo } from "react";
import { useMock, type Employee } from "../../../lib/mock-store";
import { useAuth } from "../../../lib/auth-context";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../../../components/ui/card";
import { Button } from "../../../components/ui/button";
import { Badge } from "../../../components/ui/badge";
import { Input } from "../../../components/ui/input";
import { Label } from "../../../components/ui/label";
import { Avatar, AvatarFallback, AvatarImage } from "../../../components/ui/avatar";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle, SheetTrigger } from "../../../components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../../components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "../../../components/ui/dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger
} from "../../../components/ui/dropdown-menu";
import {
  Plus, Phone, Mail, Heart, Search, MoreVertical, Edit, Trash2, Eye,
  ShieldAlert, Briefcase, Calendar, Banknote, Shield, Upload, Camera, X, Clock
} from "lucide-react";
import { FlatDatePicker } from "../../../components/ui/flat-date-picker";
import { FlatTimePicker } from "../../../components/ui/flat-time-picker";
import { initials, avatarColor, formatCurrency, formatDate } from "../../../lib/format";
import { cn } from "../../../lib/utils";
import { toast } from "sonner";
import { supabase } from "../../../integrations/supabase/client";
import { CardGridSkeleton } from "../../../components/loading-skeletons";

export default function TeamPage() {
  const { employees, addEmployee, updateEmployee, removeEmployee, setRole, removeUser, loading } = useMock();
  const { hasRole, hasAnyRole } = useAuth();
  const isAdmin = hasAnyRole(["super_admin", "admin"]);
  const [q, setQ] = useState("");
  const [dept, setDept] = useState("All");

  const allDepts = useMemo(() => {
    const defaults = ["All", "Engineering", "Design", "SEO", "Management"];
    const set = new Set(defaults);
    employees.forEach(e => {
      if (e.department) {
        set.add(e.department);
      }
    });
    return Array.from(set);
  }, [employees]);

  const [selectedEmp, setSelectedEmp] = useState<Employee | null>(null);
  const [editingEmp, setEditingEmp] = useState<Employee | null>(null);
  const [managingRole, setManagingRole] = useState<Employee | null>(null);
  const [userRoles, setUserRoles] = useState<string[]>([]);
  const [userId, setUserId] = useState<string | null>(null);

  const isLoading = loading;

  const filtered = employees.filter((e) => {
    const matchQ = !q || `${e.full_name} ${e.email} ${e.designation}`.toLowerCase().includes(q.toLowerCase());
    const matchD = dept === "All" || e.department === dept;
    return matchQ && matchD;
  });

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Team Directory</h1>
          <p className="text-muted-foreground mt-1">{employees.length} people across {new Set(employees.map((e) => e.department)).size} departments.</p>
        </div>
        {isAdmin && (
          <EmployeeSheet
            mode="create"
            onSubmit={(data) => addEmployee(data)}
          />
        )}
      </div>

      <div className="flex gap-3 flex-wrap">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, email, role..." className="pl-9" />
        </div>
        <Select value={dept} onValueChange={setDept}>
          <SelectTrigger className="w-[180px]"><SelectValue /></SelectTrigger>
          <SelectContent>{allDepts.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}</SelectContent>
        </Select>
      </div>

      {isLoading ? (
        <CardGridSkeleton count={8} />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filtered.map((e) => (
            <Card
              key={e.id}
              className="group relative hover:shadow-elegant transition-all cursor-pointer border border-border/60 hover:border-primary/20"
              onClick={() => setSelectedEmp(e)}
            >
              <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity z-10">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild onClick={(ev) => ev.stopPropagation()}>
                    <Button variant="ghost" size="icon" className="h-8 w-8">
                      <MoreVertical className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={(ev) => { ev.stopPropagation(); setSelectedEmp(e); }}>
                      <Eye className="h-4 w-4 mr-2" /> View Details
                    </DropdownMenuItem>
                    {isAdmin && (
                      <>
                        <DropdownMenuItem onClick={(ev) => { ev.stopPropagation(); setEditingEmp(e); }}>
                          <Edit className="h-4 w-4 mr-2" /> Edit Employee
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          className="text-destructive focus:text-destructive"
                          onClick={(ev) => { ev.stopPropagation(); removeEmployee(e.id); }}
                        >
                          <Trash2 className="h-4 w-4 mr-2" /> Delete
                        </DropdownMenuItem>
                      </>
                    )}
                    {hasRole("super_admin") && (
                      <>
                        <DropdownMenuItem
                          className={cn(e.status === "disabled" ? "text-green-600" : "text-orange-600")}
                          onClick={(ev) => {
                            ev.stopPropagation();
                            updateEmployee(e.id, { status: e.status === "disabled" ? "active" : "disabled" });
                          }}
                        >
                          <ShieldAlert className="h-4 w-4 mr-2" />
                          {e.status === "disabled" ? "Enable Account" : "Disable Account"}
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={async (ev) => {
                          ev.stopPropagation();
                          // Find user ID by email
                          const { data } = await supabase.from("profiles").select("id").eq("email", e.email).maybeSingle();
                          if (data) {
                            setUserId(data.id);
                            const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", data.id);
                            setUserRoles((roles || []).map(r => r.role));
                            setManagingRole(e);
                          } else {
                            toast.error("This employee doesn't have a user account yet.");
                          }
                        }}>
                          <Shield className="h-4 w-4 mr-2" /> Manage Access
                        </DropdownMenuItem>
                      </>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>

              <CardHeader className="pb-3">
                <div className="flex items-start gap-3">
                  <Avatar className="h-12 w-12 border-2 border-background shadow-sm">
                    {e.avatar_url && <AvatarImage src={e.avatar_url} className="object-cover" />}
                    <AvatarFallback className={cn("text-white", avatarColor(e.full_name))}>
                      {initials(e.full_name)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <CardTitle className="text-base truncate group-hover:text-primary transition-colors">{e.full_name}</CardTitle>
                    <CardDescription className="text-xs truncate font-medium">{e.designation}</CardDescription>
                    <div className="flex items-center gap-2 mt-1.5">
                      <Badge variant="secondary" className="text-[10px] h-5">{e.department}</Badge>
                      {e.status === "disabled" && <Badge variant="destructive" className="text-[10px] h-5 uppercase">Disabled</Badge>}
                    </div>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-2 text-xs text-muted-foreground">
                <div className="flex items-center gap-2 truncate"><Mail className="h-3.5 w-3.5 shrink-0 text-primary/60" />{e.email}</div>
                <div className="flex items-center gap-2"><Phone className="h-3.5 w-3.5 shrink-0 text-primary/60" />{e.phone}</div>
                <div className="flex items-center gap-2"><Heart className="h-3.5 w-3.5 shrink-0 text-destructive/60" /> {e.blood_group} · joined {formatDate(e.joined_at)}</div>
                <div className="text-foreground font-semibold pt-2 border-t mt-2 flex justify-between items-center">
                  {isAdmin ? (
                    <span>{formatCurrency(e.base_salary, "BDT")}/mo</span>
                  ) : (
                    <span className="text-muted-foreground font-normal">Team Member</span>
                  )}
                  <span className="text-[10px] text-muted-foreground font-normal bg-muted px-1.5 py-0.5 rounded">ID: {e.employee_code || e.id.slice(0, 8)}</span>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Details Dialog */}
      <Dialog open={!!selectedEmp} onOpenChange={(o) => !o && setSelectedEmp(null)}>
        <DialogContent className="sm:max-w-[500px]">
          {selectedEmp && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-4 mb-4">
                  <Avatar className={cn("h-16 w-16 border-4 border-muted", selectedEmp.status === "disabled" && "opacity-50")}>
                    {selectedEmp.avatar_url && <AvatarImage src={selectedEmp.avatar_url} className="object-cover" />}
                    <AvatarFallback className={cn("text-xl text-white", avatarColor(selectedEmp.full_name))}>
                      {initials(selectedEmp.full_name)}
                    </AvatarFallback>
                  </Avatar>
                  <div>
                    <div className="flex items-center gap-2">
                      <DialogTitle className="text-2xl">{selectedEmp.full_name}</DialogTitle>
                      {selectedEmp.status === "disabled" && <Badge variant="destructive">DISABLED</Badge>}
                    </div>
                    <DialogDescription className="text-base font-medium text-primary">
                      {selectedEmp.designation}
                    </DialogDescription>
                  </div>
                </div>
              </DialogHeader>

              <div className="grid grid-cols-2 gap-6 py-4">
                <InfoItem icon={Mail} label="Email Address" value={selectedEmp.email} />
                <InfoItem icon={Phone} label="Phone Number" value={selectedEmp.phone} />
                <InfoItem icon={Briefcase} label="Department" value={selectedEmp.department} />
                <InfoItem icon={Calendar} label="Joining Date" value={formatDate(selectedEmp.joined_at)} />
                <InfoItem icon={Heart} label="Blood Group" value={selectedEmp.blood_group} />
                <InfoItem icon={ShieldAlert} label="Emergency Contact" value={selectedEmp.emergency_contact} />
                {isAdmin && <InfoItem icon={Banknote} label="Base Salary" value={formatCurrency(selectedEmp.base_salary, "BDT")} />}
                <InfoItem icon={Search} label="Employee ID" value={selectedEmp.employee_code || selectedEmp.id.slice(0, 8)} />
              </div>

              <DialogFooter className="mt-6">
                <Button variant="outline" onClick={() => setSelectedEmp(null)}>Close</Button>
                {isAdmin && (
                  <Button onClick={() => {
                    const emp = selectedEmp;
                    setSelectedEmp(null);
                    setEditingEmp(emp);
                  }}>
                    <Edit className="h-4 w-4 mr-2" /> Edit Details
                  </Button>
                )}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Role Management Dialog */}
      <Dialog open={!!managingRole} onOpenChange={(o) => !o && setManagingRole(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Manage Access: {managingRole?.full_name}</DialogTitle>
            <DialogDescription>Grant or remove administrative roles for this team member.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            {["super_admin", "project_manager", "staff"].map((role) => {
              const has = userRoles.includes(role);
              return (
                <div key={role} className="flex items-center justify-between p-3 border rounded-lg">
                  <span className="capitalize font-medium">{role.replace("_", " ")}</span>
                  <Button
                    size="sm"
                    variant={has ? "destructive" : "default"}
                    onClick={async () => {
                      if (!userId) return;
                      await setRole(userId, role, !has);
                      setUserRoles(prev => has ? prev.filter(r => r !== role) : [...prev, role]);
                    }}
                  >
                    {has ? "Revoke" : "Grant"}
                  </Button>
                </div>
              );
            })}

            <div className="pt-4 border-t mt-4">
              <Button
                variant="destructive"
                className="w-full gap-2"
                onClick={async () => {
                  if (!userId || !managingRole) return;
                  if (confirm(`Are you sure you want to permanently delete the user account for ${managingRole.full_name}? This will remove their profile and all assigned roles.`)) {
                    await removeUser(userId);
                    setManagingRole(null);
                  }
                }}
              >
                <Trash2 className="h-4 w-4" /> Delete User Account
              </Button>
              <p className="text-[10px] text-muted-foreground mt-2 text-center">
                This action removes access and profile data from the database.
              </p>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Edit Sheet */}
      {isAdmin && editingEmp && (
        <EmployeeSheet
          key={editingEmp.id}
          mode="edit"
          initialData={editingEmp}
          open={!!editingEmp}
          onOpenChange={(o) => !o && setEditingEmp(null)}
          onSubmit={(data) => updateEmployee(editingEmp.id, data)}
        />
      )}
    </div>
  );
}

function InfoItem({ icon: Icon, label, value }: { icon: any; label: string; value: string }) {
  return (
    <div className="space-y-1">
      <div className="flex items-center gap-2 text-muted-foreground">
        <Icon className="h-3.5 w-3.5" />
        <span className="text-[10px] font-semibold uppercase tracking-wider">{label}</span>
      </div>
      <p className="text-sm font-medium">{value}</p>
    </div>
  );
}

function EmployeeSheet({
  mode,
  initialData,
  onSubmit,
  open: externalOpen,
  onOpenChange: externalOnOpenChange
}: {
  mode: "create" | "edit";
  initialData?: Employee;
  onSubmit: (e: Omit<Employee, "id">) => void;
  open?: boolean;
  onOpenChange?: (o: boolean) => void;
}) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = externalOpen ?? internalOpen;
  const setOpen = externalOnOpenChange ?? setInternalOpen;

  const { employees } = useMock();
  const allDepts = useMemo(() => {
    const defaults = ["Engineering", "Design", "SEO", "Management"];
    const set = new Set(defaults);
    employees.forEach(e => {
      if (e.department && e.department !== "All") {
        set.add(e.department);
      }
    });
    if (initialData?.department) {
      set.add(initialData.department);
    }
    return Array.from(set);
  }, [employees, initialData]);

  const [newDeptName, setNewDeptName] = useState("");

  const [f, setF] = useState({
    employee_code: initialData?.employee_code ?? "",
    full_name: initialData?.full_name ?? "",
    email: initialData?.email ?? "",
    designation: initialData?.designation ?? "",
    department: initialData?.department ?? "Engineering",
    phone: initialData?.phone ?? "",
    blood_group: initialData?.blood_group ?? "",
    emergency_contact: initialData?.emergency_contact ?? "",
    joined_at: initialData?.joined_at ?? new Date().toISOString().slice(0, 10),
    base_salary: initialData?.base_salary?.toString() ?? "0",
    avatar_url: initialData?.avatar_url ?? "",
    office_start: initialData?.office_start ?? "09:00",
    office_end: initialData?.office_end ?? "18:00",
  });

  const [uploading, setUploading] = useState(false);

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setUploading(true);
      const fileExt = file.name.split('.').pop();
      const fileName = `${Math.random()}.${fileExt}`;
      const filePath = `${fileName}`;

      const { data, error } = await supabase.storage
        .from('avatars')
        .upload(filePath, file);

      if (error) {
        if (error.message.toLowerCase().includes("bucket not found")) {
          const reader = new FileReader();
          reader.onloadend = () => {
            setF({ ...f, avatar_url: reader.result as string });
          };
          reader.readAsDataURL(file);
          toast.warning("Storage bucket 'avatars' not found. Please create it in Supabase dashboard for permanent storage.", {
            duration: 5000,
          });
          return;
        }
        throw error;
      }

      const { data: { publicUrl } } = supabase.storage
        .from('avatars')
        .getPublicUrl(filePath);

      setF({ ...f, avatar_url: publicUrl });
      toast.success("Image uploaded successfully");
    } catch (err: any) {
      if (!err.message?.toLowerCase().includes("bucket not found")) {
        console.error("Storage Error:", err);
        toast.error("Upload failed: " + err.message);
      }
    } finally {
      setUploading(false);
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const finalDepartment = f.department === "create_new" ? newDeptName.trim() : f.department;
    if (!finalDepartment) {
      toast.error("Department is required");
      return;
    }
    onSubmit({ ...f, department: finalDepartment, base_salary: Number(f.base_salary) || 0 });
    setOpen(false);
    if (mode === "create") {
      setF({
        employee_code: "",
        full_name: "", email: "", designation: "", department: "Engineering",
        phone: "", blood_group: "", emergency_contact: "",
        joined_at: new Date().toISOString().slice(0, 10), base_salary: "0",
        avatar_url: "",
        office_start: "09:00",
        office_end: "18:00"
      });
      setNewDeptName("");
    }
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      {mode === "create" && (
        <SheetTrigger asChild>
          <Button><Plus className="h-4 w-4 mr-1.5" /> Add employee</Button>
        </SheetTrigger>
      )}
      <SheetContent className="flex flex-col h-full p-0 w-full sm:max-w-[450px]">
        <div className="py-3 px-6 border-b border-border/40 shrink-0">
          <SheetHeader>
            <SheetTitle>{mode === "create" ? "Add employee" : "Edit employee"}</SheetTitle>
            <SheetDescription>
              {mode === "create"
                ? "Add a new team member to the directory."
                : `Update information for ${initialData?.full_name}.`}
            </SheetDescription>
          </SheetHeader>
        </div>

        <form onSubmit={submit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto p-6 space-y-4">
            <div className="flex flex-col items-center gap-4 mb-6">
              <div className="relative group">
                <Avatar className="h-24 w-24 border-4 border-muted shadow-lg">
                  {f.avatar_url && <AvatarImage src={f.avatar_url} className="object-cover" />}
                  <AvatarFallback className="text-2xl bg-primary/10 text-primary">
                    <Camera className="h-8 w-8" />
                  </AvatarFallback>
                </Avatar>
                <label
                  className="absolute inset-0 flex items-center justify-center bg-black/40 text-white rounded-full opacity-0 group-hover:opacity-100 cursor-pointer transition-opacity"
                  htmlFor="avatar-upload"
                >
                  {uploading ? "..." : <Upload className="h-6 w-6" />}
                </label>
                <input
                  id="avatar-upload"
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleUpload}
                  disabled={uploading}
                />
                {f.avatar_url && (
                  <Button
                    type="button"
                    variant="destructive"
                    size="icon"
                    className="absolute -top-1 -right-1 h-6 w-6 rounded-full"
                    onClick={() => setF({ ...f, avatar_url: "" })}
                  >
                    <X className="h-3 w-3" />
                  </Button>
                )}
              </div>
              <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-widest">
                {f.avatar_url ? "Profile Picture Set" : "Upload Profile Picture"}
              </p>
            </div>

            <Fld label="Employee ID (Custom)">
              <Input placeholder="e.g. CNDEV-101" value={f.employee_code} onChange={(e) => setF({ ...f, employee_code: e.target.value })} />
            </Fld>
            <Fld label="Full name">
              <Input required value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} />
            </Fld>
            <div className="grid grid-cols-2 gap-4">
              <Fld label="Email Address">
                <Input type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
              </Fld>
              <Fld label="Phone Number">
                <Input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
              </Fld>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Fld label="Designation">
                <Input value={f.designation} onChange={(e) => setF({ ...f, designation: e.target.value })} />
              </Fld>
              <Fld label="Department">
                <Select value={f.department} onValueChange={(v) => setF({ ...f, department: v })}>
                  <SelectTrigger className="cursor-pointer"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {allDepts.map((d) => (
                      <SelectItem key={d} value={d} className="cursor-pointer">{d}</SelectItem>
                    ))}
                    <SelectItem value="create_new" className="font-semibold text-primary cursor-pointer border-t border-border mt-1">
                      + Create New Department...
                    </SelectItem>
                  </SelectContent>
                </Select>
              </Fld>
            </div>
            {f.department === "create_new" && (
              <div className="space-y-1.5 bg-primary/5 p-3 rounded-xl border border-primary/10">
                <Label htmlFor="newDept" className="text-xs font-semibold text-primary">New Department Name *</Label>
                <Input
                  id="newDept"
                  value={newDeptName}
                  onChange={e => setNewDeptName(e.target.value)}
                  placeholder="e.g. Marketing, HR, QA"
                  required
                />
              </div>
            )}
            <div className="grid grid-cols-2 gap-4">
              <Fld label="Blood Group">
                <Input value={f.blood_group} onChange={(e) => setF({ ...f, blood_group: e.target.value })} />
              </Fld>
              <Fld label="Joining Date">
                <FlatDatePicker date={f.joined_at} onChange={(v) => setF({ ...f, joined_at: v })} />
              </Fld>
            </div>
            <Fld label="Emergency Contact Info">
              <Input value={f.emergency_contact} onChange={(e) => setF({ ...f, emergency_contact: e.target.value })} />
            </Fld>
            <Fld label="Base Monthly Salary (BDT)">
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-xs">৳</span>
                <Input type="number" className="pl-7" value={f.base_salary} onChange={(e) => setF({ ...f, base_salary: e.target.value })} />
              </div>
            </Fld>

            <div className="grid grid-cols-2 gap-4 p-4 bg-primary/5 rounded-2xl border border-primary/10 mt-2">
              <Fld label="Office Start">
                <FlatTimePicker value={f.office_start} onChange={(v) => setF({ ...f, office_start: v })} placeholder="09:00 AM" />
              </Fld>
              <Fld label="Office End">
                <FlatTimePicker value={f.office_end} onChange={(v) => setF({ ...f, office_end: v })} placeholder="06:00 PM" />
              </Fld>
            </div>
          </div>

          <div className="py-3 px-6 border-t border-border shrink-0 bg-card/50">
            <SheetFooter className="mt-0">
              <Button type="submit" className="w-full cursor-pointer">
                {mode === "create" ? "Add to Directory" : "Save Changes"}
              </Button>
            </SheetFooter>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}

function Fld({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="space-y-1.5"><Label className="text-xs font-semibold">{label}</Label>{children}</div>;
}
