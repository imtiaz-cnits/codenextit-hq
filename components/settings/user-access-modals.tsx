"use client";

import { useEffect, useState } from "react";
import { Link as LinkIcon, Loader2, RefreshCw, RotateCcw, Shield, UserPlus, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import {
  createUserAccount,
  resetUserPermissionOverride,
  toggleUserPermissionOverride,
  updateUserRolesAndStatus,
  type SerializedSettingsRole,
  type SerializedSettingsUser,
} from "@/app/actions/settings";
import { STAFF_GROUPS } from "@/components/shell/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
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
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

export const ALL_MODULE_CATALOG = (() => {
  const seen = new Set<string>();
  const list: Array<{ moduleKey: string; label: string; group: string; icon: LucideIcon }> = [];
  for (const g of STAFF_GROUPS) {
    for (const item of g.items) {
      const key = item.module ?? item.label.toLowerCase().replace(/\s+/g, "_");
      if (seen.has(key)) continue;
      seen.add(key);
      list.push({ moduleKey: key, label: item.label, group: g.label, icon: item.icon });
    }
  }
  return list;
})();

interface CreateUserSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  roles: SerializedSettingsRole[];
  clients: Array<{ id: string; companyName: string }>;
  isSuperAdmin: boolean;
  onCreated: () => Promise<void>;
}

export function CreateUserSheet({
  open,
  onOpenChange,
  roles,
  clients,
  isSuperAdmin,
  onCreated,
}: CreateUserSheetProps) {
  const [submitting, setSubmitting] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [designation, setDesignation] = useState("");
  const [selectedRoleIds, setSelectedRoleIds] = useState<string[]>([]);
  const [clientId, setClientId] = useState<string>("none");

  const availableRoles = roles.filter((r) => isSuperAdmin || r.slug !== "super_admin");
  const isClientRoleSelected = roles.some(
    (r) => r.slug === "client" && selectedRoleIds.includes(r.id)
  );

  function toggleRole(roleId: string) {
    setSelectedRoleIds((prev) =>
      prev.includes(roleId) ? prev.filter((id) => id !== roleId) : [...prev, roleId]
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (selectedRoleIds.length === 0) {
      toast.error("Please select at least one role.");
      return;
    }

    setSubmitting(true);
    const res = await createUserAccount({
      name,
      email,
      password,
      designation,
      roleIds: selectedRoleIds,
      clientId: clientId === "none" ? null : clientId,
    });
    setSubmitting(false);

    if (!res.ok) {
      toast.error(res.error);
      return;
    }

    toast.success("Account created successfully.");
    setName("");
    setEmail("");
    setPassword("");
    setDesignation("");
    setSelectedRoleIds([]);
    setClientId("none");
    onOpenChange(false);
    await onCreated();
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex flex-col h-full p-0 w-full sm:max-w-2xl">
        <div className="relative overflow-hidden py-4 px-6 border-b border-primary/15 bg-gradient-to-br from-primary/[0.08] via-card/90 to-primary-glow/[0.05] shrink-0 pr-14">
          <SheetHeader>
            <SheetTitle className="flex items-center gap-2">
              <UserPlus className="h-4 w-4 text-primary" /> Provision New Account
            </SheetTitle>
            <SheetDescription>
              Create a Staff ERP user or Client Portal account with Better Auth credentials.
            </SheetDescription>
          </SheetHeader>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto p-[10px] sm:p-4 space-y-[10px] sm:space-y-3.5">
            <SheetSectionCard icon={<UserPlus />} title="Account Credentials">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="new-user-name">Full Name</Label>
                  <Input
                    id="new-user-name"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Tariq Hasan"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="new-user-designation">Designation</Label>
                  <Input
                    id="new-user-designation"
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                    placeholder="e.g. Project Manager"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="new-user-email">Email Address</Label>
                <Input
                  id="new-user-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="e.g. tariq@codenextit.com"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="new-user-password">Initial Password</Label>
                <PasswordInput
                  id="new-user-password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                />
              </div>
            </SheetSectionCard>

            <SheetSectionCard icon={<Shield />} title="Roles & Access">
              <div className="space-y-2">
                <Label>Assigned Roles</Label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {availableRoles.map((role) => {
                    const active = selectedRoleIds.includes(role.id);
                    return (
                      <Button
                        key={role.id}
                        type="button"
                        variant={active ? "default" : "outline"}
                        size="sm"
                        onClick={() => toggleRole(role.id)}
                        className="justify-between cursor-pointer h-9"
                      >
                        <span className="truncate">{role.name}</span>
                        <span className="text-[10px] opacity-80">{active ? "Selected" : "Add"}</span>
                      </Button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>
                  Linked Client {isClientRoleSelected ? "(Required for Client Portal)" : "(Optional)"}
                </Label>
                <Select value={clientId} onValueChange={setClientId}>
                  <SelectTrigger className="cursor-pointer">
                    <SelectValue placeholder="Select a client company" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No linked client (Staff)</SelectItem>
                    {clients.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.companyName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </SheetSectionCard>
          </div>

          <div className="py-3.5 px-6 border-t border-primary/15 shrink-0 bg-muted/20 backdrop-blur-sm">
            <SheetFooter className="mt-0">
              <Button type="submit" disabled={submitting} className="w-full cursor-pointer">
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <UserPlus className="h-4 w-4 mr-2" />
                )}
                Create User Account
              </Button>
            </SheetFooter>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}

interface ManageUserDialogProps {
  user: SerializedSettingsUser | null;
  onClose: () => void;
  roles: SerializedSettingsRole[];
  clients: Array<{ id: string; companyName: string }>;
  isSuperAdmin: boolean;
  currentUserId: string;
  onSaved: () => Promise<void>;
}

export function ManageUserDialog({
  user,
  onClose,
  roles,
  clients,
  isSuperAdmin,
  currentUserId,
  onSaved,
}: ManageUserDialogProps) {
  const [isActive, setIsActive] = useState(true);
  const [designation, setDesignation] = useState("");
  const [clientId, setClientId] = useState("none");
  const [selectedRoleIds, setSelectedRoleIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) return;
    setIsActive(user.isActive);
    setDesignation(user.designation ?? "");
    setClientId(user.clientId ?? "none");
    setSelectedRoleIds(user.roles.map((r) => r.id));
  }, [user]);

  if (!user) return null;

  const isSelf = user.id === currentUserId;
  const availableRoles = roles.filter((r) => isSuperAdmin || r.slug !== "super_admin");

  function toggleRole(roleId: string) {
    setSelectedRoleIds((prev) =>
      prev.includes(roleId) ? prev.filter((id) => id !== roleId) : [...prev, roleId]
    );
  }

  async function handleSave() {
    if (!user) return;
    setSaving(true);
    const res = await updateUserRolesAndStatus({
      userId: user.id,
      isActive,
      designation,
      clientId: clientId === "none" ? null : clientId,
      roleIds: selectedRoleIds,
    });
    setSaving(false);

    if (!res.ok) {
      toast.error(res.error);
      return;
    }

    toast.success("User access updated.");
    onClose();
    await onSaved();
  }

  return (
    <Dialog open={Boolean(user)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md p-5 rounded-2xl space-y-3">
        <DialogHeader>
          <DialogTitle>Manage {user.name}</DialogTitle>
          <DialogDescription>{user.email}</DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="flex items-center justify-between rounded-lg border border-border/50 bg-muted/20 p-3">
            <div>
              <div className="text-sm font-medium">Account Active</div>
              <div className="text-xs text-muted-foreground">
                Deactivating revokes active sessions immediately.
              </div>
            </div>
            <Switch
              checked={isActive}
              disabled={isSelf}
              onCheckedChange={setIsActive}
              aria-label="Toggle active status"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="manage-designation">Designation</Label>
            <Input
              id="manage-designation"
              value={designation}
              onChange={(e) => setDesignation(e.target.value)}
              placeholder="e.g. Senior Developer"
            />
          </div>

          <div className="space-y-1.5">
            <Label>Roles</Label>
            <div className="grid grid-cols-2 gap-2">
              {availableRoles.map((role) => {
                const active = selectedRoleIds.includes(role.id);
                return (
                  <Button
                    key={role.id}
                    type="button"
                    size="sm"
                    variant={active ? "default" : "outline"}
                    onClick={() => toggleRole(role.id)}
                    className="justify-between cursor-pointer h-8 text-xs"
                  >
                    <span className="truncate">{role.name}</span>
                  </Button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="flex items-center gap-1.5">
              <LinkIcon className="h-3.5 w-3.5 text-primary" />
              Linked Client Portal Company
            </Label>
            <Select value={clientId} onValueChange={setClientId}>
              <SelectTrigger className="cursor-pointer">
                <SelectValue placeholder="Select client" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">None (Internal Staff)</SelectItem>
                {clients.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.companyName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <DialogFooter className="pt-2">
          <Button variant="outline" onClick={onClose} className="cursor-pointer">
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={saving} className="cursor-pointer">
            {saving && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}
            Save Changes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface UserPermissionsDialogProps {
  user: SerializedSettingsUser | null;
  roles: SerializedSettingsRole[];
  onClose: () => void;
  onChanged: () => Promise<void>;
}

export function UserPermissionsDialog({
  user,
  roles,
  onClose,
  onChanged,
}: UserPermissionsDialogProps) {
  const [busyModule, setBusyModule] = useState<string | null>(null);

  if (!user) return null;

  const isTargetSuperAdmin = user.roles.some((r) => r.slug === "super_admin");
  const roleGranted = new Set<string>();
  for (const ur of user.roles) {
    const fullRole = roles.find((r) => r.id === ur.id);
    if (!fullRole) continue;
    for (const p of fullRole.permissions) {
      if (p.isEnabled) roleGranted.add(p.moduleKey);
    }
  }
  const overrides = new Map<string, boolean>();
  for (const ov of user.userPermissions) {
    overrides.set(ov.moduleKey, ov.isEnabled);
  }

  async function handleToggle(moduleKey: string, nextValue: boolean) {
    if (!user) return;
    setBusyModule(moduleKey);
    const res = await toggleUserPermissionOverride({
      userId: user.id,
      moduleKey,
      isEnabled: nextValue,
    });
    setBusyModule(null);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    await onChanged();
  }

  async function handleReset(moduleKey: string) {
    if (!user) return;
    setBusyModule(moduleKey);
    const res = await resetUserPermissionOverride({ userId: user.id, moduleKey });
    setBusyModule(null);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    await onChanged();
  }

  return (
    <Dialog open={Boolean(user)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl p-5 rounded-2xl space-y-3 max-h-[88vh] flex flex-col">
        <DialogHeader>
          <div className="flex items-center gap-3 pr-6">
            <div className="h-10 w-10 rounded-full gradient-primary flex items-center justify-center text-white shrink-0 shadow-sm">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle>Module Access: {user.name}</DialogTitle>
              <DialogDescription>
                Grant extra modules or explicitly revoke role-inherited modules for this user.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {isTargetSuperAdmin ? (
          <div className="py-10 text-center space-y-2">
            <Shield className="h-9 w-9 text-primary mx-auto animate-pulse" />
            <div className="text-sm font-semibold">Super Admin Full Access</div>
            <p className="text-xs text-muted-foreground max-w-sm mx-auto">
              Super Admin accounts bypass per-module checks and always have full workspace access.
            </p>
          </div>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-2.5 pr-1 py-1">
              {ALL_MODULE_CATALOG.map((mod) => {
                const hasOverride = overrides.has(mod.moduleKey);
                const inherited = roleGranted.has(mod.moduleKey);
                const effective = hasOverride ? Boolean(overrides.get(mod.moduleKey)) : inherited;
                const isBusy = busyModule === mod.moduleKey;
                const Icon = mod.icon;

                return (
                  <div
                    key={mod.moduleKey}
                    className={cn(
                      "flex items-center justify-between gap-2.5 rounded-xl border p-3 transition-all duration-200",
                      effective
                        ? "bg-primary/5 border-primary/25 shadow-sm"
                        : "bg-muted/20 border-border/50 hover:border-border"
                    )}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={cn(
                          "h-9 w-9 rounded-lg flex items-center justify-center shrink-0 transition-colors",
                          effective
                            ? "bg-primary text-primary-foreground"
                            : "bg-muted text-muted-foreground"
                        )}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold truncate">{mod.label}</div>
                        <div className="text-[10px] text-muted-foreground flex items-center gap-1 flex-wrap">
                          <span className="uppercase tracking-tight">{mod.group}</span>
                          <span>·</span>
                          {hasOverride ? (
                            <Badge
                              variant="outline"
                              className={
                                effective
                                  ? "text-[9px] py-0 h-4 px-1.5 bg-emerald-500/10 text-emerald-600 border-emerald-500/20"
                                  : "text-[9px] py-0 h-4 px-1.5 bg-rose-500/10 text-rose-500 border-rose-500/20"
                              }
                            >
                              {effective ? "Granted" : "Revoked"}
                            </Badge>
                          ) : (
                            <span>{inherited ? "Inherited" : "Hidden"}</span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {hasOverride && (
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          disabled={isBusy}
                          onClick={() => handleReset(mod.moduleKey)}
                          className="h-7 w-7 cursor-pointer"
                          title="Reset to role default"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      <Switch
                        checked={effective}
                        disabled={isBusy}
                        onCheckedChange={(checked) => handleToggle(mod.moduleKey, checked)}
                        aria-label={`Toggle ${mod.label}`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex items-center justify-center gap-2 py-2.5 px-4 bg-muted/40 rounded-xl border border-dashed border-border/60 shrink-0">
              <RefreshCw className="h-3.5 w-3.5 text-muted-foreground" />
              <p className="text-[11px] text-muted-foreground font-medium">
                Changes take effect immediately on the user&apos;s next route navigation or refresh.
              </p>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
