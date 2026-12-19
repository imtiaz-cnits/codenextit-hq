"use client";

import { useEffect, useState } from "react";
import { Loader2, Plus, Save, Shield, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  createCustomRole,
  deleteCustomRole,
  updateRolePermissions,
  type SerializedSettingsRole,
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
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { ALL_MODULE_CATALOG } from "./user-access-modals";

interface RolesMatrixPanelProps {
  roles: SerializedSettingsRole[];
  onRefresh: () => Promise<void>;
}

export function RolesMatrixPanel({ roles, onRefresh }: RolesMatrixPanelProps) {
  const [selectedRoleId, setSelectedRoleId] = useState<string | null>(
    roles.find((r) => r.slug === "admin")?.id ?? roles[0]?.id ?? null
  );
  const [permMap, setPermMap] = useState<Record<string, boolean>>({});
  const [savingPerms, setSavingPerms] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [newRoleName, setNewRoleName] = useState("");
  const [creatingRole, setCreatingRole] = useState(false);

  const [roleToDelete, setRoleToDelete] = useState<SerializedSettingsRole | null>(null);
  const [deletingRole, setDeletingRole] = useState(false);

  const selectedRole = roles.find((r) => r.id === selectedRoleId) ?? null;

  useEffect(() => {
    if (!selectedRole) return;
    const next: Record<string, boolean> = {};
    for (const m of ALL_MODULE_CATALOG) {
      next[m.moduleKey] = false;
    }
    for (const p of selectedRole.permissions) {
      next[p.moduleKey] = p.isEnabled;
    }
    setPermMap(next);
  }, [selectedRole]);

  async function handleSavePermissions() {
    if (!selectedRole || selectedRole.slug === "super_admin") return;
    setSavingPerms(true);
    const res = await updateRolePermissions({
      roleId: selectedRole.id,
      permissions: ALL_MODULE_CATALOG.map((m) => ({
        moduleKey: m.moduleKey,
        isEnabled: Boolean(permMap[m.moduleKey]),
      })),
    });
    setSavingPerms(false);

    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(`Permissions saved for ${selectedRole.name}.`);
    await onRefresh();
  }

  async function handleCreateRole(e: React.FormEvent) {
    e.preventDefault();
    setCreatingRole(true);
    const res = await createCustomRole({ name: newRoleName });
    setCreatingRole(false);

    if (!res.ok) {
      toast.error(res.error);
      return;
    }

    toast.success(`Role "${res.data.name}" created.`);
    setNewRoleName("");
    setCreateOpen(false);
    setSelectedRoleId(res.data.id);
    await onRefresh();
  }

  async function confirmDeleteRole() {
    if (!roleToDelete) return;
    setDeletingRole(true);
    const res = await deleteCustomRole(roleToDelete.id);
    setDeletingRole(false);

    if (!res.ok) {
      toast.error(res.error);
      return;
    }

    toast.success(`Role "${roleToDelete.name}" deleted.`);
    if (selectedRoleId === roleToDelete.id) {
      setSelectedRoleId(roles[0]?.id ?? null);
    }
    setRoleToDelete(null);
    await onRefresh();
  }

  return (
    <>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="bg-card/45 border-border/50 shadow-sm h-fit">
          <CardHeader className="pb-3 flex flex-row items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">Access Roles</CardTitle>
              <CardDescription className="text-xs">
                Select a role to configure sidebar & route access.
              </CardDescription>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setCreateOpen(true)}
              className="h-8 text-xs cursor-pointer shrink-0"
            >
              <Plus className="h-3.5 w-3.5 mr-1" /> New Role
            </Button>
          </CardHeader>
          <CardContent className="p-0 divide-y divide-border/40">
            {roles.map((role) => {
              const active = role.id === selectedRoleId;
              return (
                <div
                  key={role.id}
                  onClick={() => setSelectedRoleId(role.id)}
                  className={cn(
                    "flex items-center justify-between px-4 py-3 cursor-pointer transition-colors hover:bg-muted/40",
                    active && "bg-primary/5 border-l-2 border-l-primary"
                  )}
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium truncate flex items-center gap-2">
                      {role.name}
                      {role.isSystem && (
                        <Badge variant="outline" className="text-[10px] h-4 px-1.5">
                          System
                        </Badge>
                      )}
                    </div>
                    <div className="text-[11px] text-muted-foreground font-mono">
                      {role.slug} · {role.userCount} user{role.userCount === 1 ? "" : "s"}
                    </div>
                  </div>
                  {!role.isSystem && (
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      onClick={(e) => {
                        e.stopPropagation();
                        setRoleToDelete(role);
                      }}
                      className="h-7 w-7 text-destructive hover:bg-destructive/10 cursor-pointer shrink-0"
                      aria-label={`Delete ${role.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              );
            })}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2 bg-card/45 border-border/50 shadow-sm">
          <CardHeader className="pb-3 border-b border-border/40 flex flex-row items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">
                {selectedRole ? `Permissions: ${selectedRole.name}` : "Role Permissions"}
              </CardTitle>
              <CardDescription className="text-xs">
                Changes apply atomically across all routes and Server Actions.
              </CardDescription>
            </div>
            {selectedRole && selectedRole.slug !== "super_admin" && (
              <Button
                size="sm"
                onClick={handleSavePermissions}
                disabled={savingPerms}
                className="shadow-elegant gradient-primary cursor-pointer shrink-0"
              >
                {savingPerms ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                ) : (
                  <Save className="h-3.5 w-3.5 mr-1.5" />
                )}
                Save Permissions
              </Button>
            )}
          </CardHeader>
          <CardContent className="p-5">
            {!selectedRole ? (
              <div className="py-12 text-center text-sm text-muted-foreground">
                Select a role on the left to manage its module permissions.
              </div>
            ) : selectedRole.slug === "super_admin" ? (
              <div className="py-12 text-center space-y-2">
                <Shield className="h-8 w-8 text-primary mx-auto" />
                <div className="text-sm font-semibold">Super Admin Unrestricted Access</div>
                <p className="text-xs text-muted-foreground max-w-md mx-auto">
                  Super Admin bypasses granular module permission checks and always retains full control over the Agency OS.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {ALL_MODULE_CATALOG.map((mod) => {
                  const enabled = Boolean(permMap[mod.moduleKey]);
                  const MenuIcon = mod.icon;
                  return (
                    <div
                      key={mod.moduleKey}
                      onClick={() =>
                        setPermMap((prev) => ({ ...prev, [mod.moduleKey]: !prev[mod.moduleKey] }))
                      }
                      className={cn(
                        "flex items-center justify-between gap-3 rounded-2xl border p-3.5 cursor-pointer transition-all duration-200",
                        enabled
                          ? "bg-primary/5 border-primary/25 shadow-sm"
                          : "bg-muted/15 border-border/50 hover:border-border"
                      )}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={cn(
                            "h-9 w-9 rounded-xl flex items-center justify-center shrink-0 transition-colors",
                            enabled
                              ? "bg-primary text-primary-foreground"
                              : "bg-muted text-muted-foreground"
                          )}
                        >
                          <MenuIcon className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold truncate">{mod.label}</div>
                          <div className="text-[10px] text-muted-foreground uppercase tracking-wider font-medium">
                            {mod.group}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Badge
                          variant="outline"
                          className={cn(
                            "hidden xl:inline-flex text-[10px] font-bold uppercase tracking-wider px-2 py-0.5",
                            enabled
                              ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20"
                              : "bg-muted text-muted-foreground border-transparent"
                          )}
                        >
                          {enabled ? "Allowed" : "Blocked"}
                        </Badge>
                        <Switch
                          checked={enabled}
                          onCheckedChange={(checked) =>
                            setPermMap((prev) => ({ ...prev, [mod.moduleKey]: checked }))
                          }
                          onClick={(e) => e.stopPropagation()}
                          aria-label={`Allow ${mod.label}`}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-sm p-5 rounded-2xl space-y-3">
          <DialogHeader>
            <DialogTitle>Create Custom Role</DialogTitle>
            <DialogDescription>
              Add a reusable RBAC template for a team function.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateRole} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="custom-role-name">Role Name</Label>
              <Input
                id="custom-role-name"
                required
                value={newRoleName}
                onChange={(e) => setNewRoleName(e.target.value)}
                placeholder="e.g. Sales Executive"
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
                className="cursor-pointer"
              >
                Cancel
              </Button>
              <Button type="submit" disabled={creatingRole} className="cursor-pointer">
                {creatingRole && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}
                Create Role
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={Boolean(roleToDelete)}
        onOpenChange={(o) => !o && setRoleToDelete(null)}
      >
        <AlertDialogContent className="p-5 rounded-2xl space-y-3">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete role &ldquo;{roleToDelete?.name}&rdquo;?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the role, its module permission map, and unassigns it from all users.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="cursor-pointer">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDeleteRole}
              disabled={deletingRole}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90 cursor-pointer"
            >
              {deletingRole && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}
              Delete Role
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
