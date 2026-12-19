"use client";

import { Palette, Shield, User, Webhook } from "lucide-react";
import type {
  SerializedMyProfile,
  SerializedSettingsRole,
  SerializedSettingsUser,
  SerializedWorkspaceAdminSettings,
} from "@/app/actions/settings";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { AccessControlTab } from "./access-control-tab";
import { ProfileTab } from "./profile-tab";
import { WebhooksTab } from "./webhooks-tab";
import { WorkspaceBrandingTab } from "./workspace-branding-tab";

interface SettingsViewProps {
  profile: SerializedMyProfile;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  adminData: {
    users: SerializedSettingsUser[];
    roles: SerializedSettingsRole[];
    clients: Array<{ id: string; companyName: string }>;
    workspace: SerializedWorkspaceAdminSettings;
  } | null;
}

export function SettingsView({
  profile,
  isAdmin,
  isSuperAdmin,
  adminData,
}: SettingsViewProps) {
  const showAdminTabs = isAdmin && adminData !== null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
        <p className="text-muted-foreground mt-1">
          Manage your account profile, role-based access control, branding, and integrations.
        </p>
      </div>

      <Tabs defaultValue="profile" className="space-y-6">
        <div className="overflow-x-auto pb-2 -mx-4 px-4 md:mx-0 md:px-0 scrollbar-hide bg-transparent border-none">
          <TabsList
            className={cn(
              "inline-flex w-auto md:grid md:w-full p-1 h-auto bg-muted/50 rounded-xl whitespace-nowrap",
              showAdminTabs
                ? "md:max-w-[750px] md:grid-cols-4"
                : "md:max-w-[200px] md:grid-cols-1"
            )}
          >
            <TabsTrigger
              value="profile"
              className="gap-2 px-4 py-[8px] rounded-lg data-[state=active]:bg-background data-[state=active]:shadow-sm cursor-pointer transition-all"
            >
              <User className="h-4 w-4" /> Profile
            </TabsTrigger>
            {showAdminTabs && (
              <TabsTrigger
                value="access"
                className="gap-2 px-4 py-[8px] rounded-lg data-[state=active]:bg-background data-[state=active]:shadow-sm cursor-pointer transition-all"
              >
                <Shield className="h-4 w-4" /> Access Control
              </TabsTrigger>
            )}
            {showAdminTabs && (
              <TabsTrigger
                value="workspace"
                className="gap-2 px-4 py-[8px] rounded-lg data-[state=active]:bg-background data-[state=active]:shadow-sm cursor-pointer transition-all"
              >
                <Palette className="h-4 w-4" /> Workspace & Branding
              </TabsTrigger>
            )}
            {showAdminTabs && (
              <TabsTrigger
                value="webhooks"
                className="gap-2 px-4 py-[8px] rounded-lg data-[state=active]:bg-background data-[state=active]:shadow-sm cursor-pointer transition-all"
              >
                <Webhook className="h-4 w-4" /> Webhooks
              </TabsTrigger>
            )}
          </TabsList>
        </div>

        <TabsContent value="profile" className="mt-2 outline-none">
          <ProfileTab initialProfile={profile} />
        </TabsContent>

        {showAdminTabs && (
          <TabsContent value="access" className="mt-2 outline-none">
            <AccessControlTab
              initialUsers={adminData.users}
              initialRoles={adminData.roles}
              clients={adminData.clients}
              isSuperAdmin={isSuperAdmin}
              currentUserId={profile.id}
            />
          </TabsContent>
        )}

        {showAdminTabs && (
          <TabsContent value="workspace" className="mt-2 outline-none">
            <WorkspaceBrandingTab initialSettings={adminData.workspace} />
          </TabsContent>
        )}

        {showAdminTabs && (
          <TabsContent value="webhooks" className="mt-2 outline-none">
            <WebhooksTab initialSettings={adminData.workspace} />
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}
