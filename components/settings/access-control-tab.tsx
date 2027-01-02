"use client";

import { useMemo, useState } from "react";
import { KeyRound, Search, Shield, UserCog, UserPlus, Users } from "lucide-react";
import { toast } from "sonner";
import {
  listUsersAndRoles,
  type SerializedSettingsRole,
  type SerializedSettingsUser,
} from "@/app/actions/settings";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { avatarColor, initials } from "@/lib/format";
import { RolesMatrixPanel } from "./roles-matrix-panel";
import {
  CreateUserSheet,
  ManageUserDialog,
  UserPermissionsDialog,
} from "./user-access-modals";

interface AccessControlTabProps {
  initialUsers: SerializedSettingsUser[];
  initialRoles: SerializedSettingsRole[];
  clients: Array<{ id: string; companyName: string }>;
  isSuperAdmin: boolean;
  currentUserId: string;
}

function getRoleBadgeClass(slug: string): string {
  switch (slug) {
    case "super_admin":
      return "bg-destructive/15 text-destructive border-destructive/20";
    case "admin":
      return "bg-indigo-500/15 text-indigo-500 border-indigo-500/20";
    case "project_manager":
      return "bg-sky-500/15 text-sky-500 border-sky-500/20";
    case "staff":
      return "bg-primary/10 text-primary border-primary/20";
    case "client":
      return "bg-emerald-500/10 text-emerald-600 border-emerald-500/20";
    default:
      return "bg-amber-500/10 text-amber-600 border-amber-500/20";
  }
}

export function AccessControlTab({
  initialUsers,
  initialRoles,
  clients,
  isSuperAdmin,
  currentUserId,
}: AccessControlTabProps) {
  const [users, setUsers] = useState<SerializedSettingsUser[]>(initialUsers);
  const [roles, setRoles] = useState<SerializedSettingsRole[]>(initialRoles);
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [manageUser, setManageUser] = useState<SerializedSettingsUser | null>(null);
  const [permUserId, setPermUserId] = useState<string | null>(null);

  const permUser = useMemo(
    () => (permUserId ? users.find((u) => u.id === permUserId) ?? null : null),
    [permUserId, users]
  );

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.designation ?? "").toLowerCase().includes(q) ||
        (u.clientCompanyName ?? "").toLowerCase().includes(q)
    );
  }, [users, search]);

  async function refreshData() {
    const res = await listUsersAndRoles();
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    setUsers(res.data.users);
    setRoles(res.data.roles);
  }

  return (
    <div className="space-y-5">
      <Tabs defaultValue="users" className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="overflow-x-auto pb-2 -mx-4 px-4 md:mx-0 md:px-0 scrollbar-hide bg-transparent border-none">
            <TabsList className="inline-flex w-auto md:grid md:w-full md:max-w-[400px] md:grid-cols-2 p-1 h-auto bg-card/75 border border-primary/12 rounded-2xl cnit-glow-surface gap-1 whitespace-nowrap">
              <TabsTrigger
                value="users"
                className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
              >
                <Users className="h-4 w-4" /> Users ({users.length})
              </TabsTrigger>
              <TabsTrigger
                value="roles"
                className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
              >
                <KeyRound className="h-4 w-4" /> Roles & Matrix ({roles.length})
              </TabsTrigger>
            </TabsList>
          </div>

          <Button
            onClick={() => setCreateOpen(true)}
            className="shadow-elegant gradient-primary cursor-pointer shrink-0"
          >
            <UserPlus className="h-4 w-4 mr-1.5" /> New User Account
          </Button>
        </div>

        <TabsContent value="users" className="space-y-4 outline-none">
          <div className="bg-card/70 backdrop-blur-sm border border-primary/12 cnit-glow-surface p-3.5 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search users by name, email, designation, or client..."
                className="pl-9 h-10 rounded-xl bg-background/60"
              />
            </div>
            <div className="text-xs text-muted-foreground font-medium">
              Showing <span className="font-mono font-semibold text-foreground">{filteredUsers.length}</span> of {users.length} accounts
            </div>
          </div>

          {/* Desktop Table */}
          <Card className="hidden md:block bg-card/75 border-primary/12 shadow-sm overflow-hidden">
            <CardHeader className="py-3.5 px-5 border-b border-border/40">
              <CardTitle className="text-sm font-semibold">Users List ({filteredUsers.length})</CardTitle>
              <CardDescription className="text-xs">
                Promote staff, link clients to portal accounts, and manage per-user module overrides.
              </CardDescription>
            </CardHeader>
            <Table>
              <TableHeader className="bg-muted/30">
                <TableRow>
                  <TableHead className="text-[10px] uppercase tracking-wider font-semibold">User</TableHead>
                  <TableHead className="text-[10px] uppercase tracking-wider font-semibold">Roles</TableHead>
                  <TableHead className="text-[10px] uppercase tracking-wider font-semibold">Linked Client</TableHead>
                  <TableHead className="text-[10px] uppercase tracking-wider font-semibold">Status</TableHead>
                  <TableHead className="text-right text-[10px] uppercase tracking-wider font-semibold">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredUsers.map((u) => (
                  <TableRow key={u.id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <Avatar className="h-8 w-8">
                          {u.image && <AvatarImage src={u.image} className="object-cover" />}
                          <AvatarFallback className={avatarColor(u.name)}>
                            {initials(u.name || u.email)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <div className="font-medium text-sm truncate">{u.name}</div>
                          <div className="text-xs text-muted-foreground truncate">
                            {u.email}
                            {u.designation ? ` · ${u.designation}` : ""}
                          </div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {u.roles.map((r) => (
                          <Badge
                            key={r.id}
                            variant="outline"
                            className={`text-[10px] ${getRoleBadgeClass(r.slug)}`}
                          >
                            {r.name}
                          </Badge>
                        ))}
                        {u.roles.length === 0 && (
                          <span className="text-xs text-muted-foreground">No roles</span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {u.clientCompanyName ?? "—"}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className={
                          u.isActive
                            ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20 text-xs"
                            : "bg-rose-500/10 text-rose-500 border-rose-500/20 text-xs"
                        }
                      >
                        {u.isActive ? "Active" : "Disabled"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setPermUserId(u.id)}
                          className="h-8 text-xs cursor-pointer"
                        >
                          <Shield className="h-3.5 w-3.5 mr-1" />
                          Overrides
                          {u.userPermissions.length > 0 && ` (${u.userPermissions.length})`}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setManageUser(u)}
                          className="h-8 text-xs cursor-pointer"
                        >
                          <UserCog className="h-3.5 w-3.5 mr-1" /> Manage
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>

          {/* Mobile Stacked Cards */}
          <div className="md:hidden space-y-3">
            {filteredUsers.map((u) => (
              <Card
                key={u.id}
                className="group overflow-hidden transition-all duration-300 hover:shadow-lg bg-card/75 border border-primary/12"
              >
                <CardContent className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar className="h-9 w-9 shrink-0">
                        {u.image && <AvatarImage src={u.image} className="object-cover" />}
                        <AvatarFallback className={avatarColor(u.name)}>
                          {initials(u.name || u.email)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <div className="font-semibold text-sm truncate">{u.name}</div>
                        <div className="text-xs text-muted-foreground truncate">{u.email}</div>
                      </div>
                    </div>
                    <Badge
                      variant="outline"
                      className={
                        u.isActive
                          ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20 text-[10px]"
                          : "bg-rose-500/10 text-rose-500 border-rose-500/20 text-[10px]"
                      }
                    >
                      {u.isActive ? "Active" : "Disabled"}
                    </Badge>
                  </div>

                  <div className="flex flex-wrap gap-1">
                    {u.roles.map((r) => (
                      <Badge
                        key={r.id}
                        variant="outline"
                        className={`text-[10px] ${getRoleBadgeClass(r.slug)}`}
                      >
                        {r.name}
                      </Badge>
                    ))}
                  </div>

                  {u.clientCompanyName && (
                    <div className="text-xs text-muted-foreground">
                      Linked client: <span className="text-foreground font-medium">{u.clientCompanyName}</span>
                    </div>
                  )}

                  <div className="flex gap-2 pt-1">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setPermUserId(u.id)}
                      className="flex-1 h-8 text-xs cursor-pointer"
                    >
                      <Shield className="h-3.5 w-3.5 mr-1" /> Overrides
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setManageUser(u)}
                      className="flex-1 h-8 text-xs cursor-pointer"
                    >
                      <UserCog className="h-3.5 w-3.5 mr-1" /> Manage
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="roles" className="outline-none">
          <RolesMatrixPanel roles={roles} onRefresh={refreshData} />
        </TabsContent>
      </Tabs>

      <CreateUserSheet
        open={createOpen}
        onOpenChange={setCreateOpen}
        roles={roles}
        clients={clients}
        isSuperAdmin={isSuperAdmin}
        onCreated={refreshData}
      />

      <ManageUserDialog
        user={manageUser}
        onClose={() => setManageUser(null)}
        roles={roles}
        clients={clients}
        isSuperAdmin={isSuperAdmin}
        currentUserId={currentUserId}
        onSaved={refreshData}
      />

      <UserPermissionsDialog
        user={permUser}
        roles={roles}
        onClose={() => setPermUserId(null)}
        onChanged={refreshData}
      />
    </div>
  );
}
