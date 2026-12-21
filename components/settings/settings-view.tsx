"use client";

import { Palette, Settings, Shield, User, Webhook } from "lucide-react";
import { PageHeroBanner } from "@/components/ui/page-banner";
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
    <div className="space-y-4">
      <PageHeroBanner
        icon={<Settings className="h-5 w-5" />}
        title="Settings"
        description="Manage your account profile, role-based access control, branding, and integrations."
      />

      <Tabs defaultValue="profile" className="space-y-6">
        <div className="overflow-x-auto pb-2 -mx-4 px-4 md:mx-0 md:px-0 scrollbar-hide bg-transparent border-none">
          <TabsList
            className={cn(
              "inline-flex w-auto md:grid md:w-full p-1 h-auto bg-card/70 border border-border/60 rounded-2xl shadow-sm backdrop-blur-sm gap-1 whitespace-nowrap",
              showAdminTabs
                ? "md:max-w-[750px] md:grid-cols-4"
                : "md:max-w-[200px] md:grid-cols-1"
            )}
          >
            <TabsTrigger
              value="profile"
              className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
            >
              <User className="h-4 w-4" /> Profile
            </TabsTrigger>
            {showAdminTabs && (
              <TabsTrigger
                value="access"
                className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
              >
                <Shield className="h-4 w-4" /> Access Control
              </TabsTrigger>
            )}
            {showAdminTabs && (
              <TabsTrigger
                value="workspace"
                className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
              >
                <Palette className="h-4 w-4" /> Workspace & Branding
              </TabsTrigger>
            )}
            {showAdminTabs && (
              <TabsTrigger
                value="webhooks"
                className="gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm cursor-pointer transition-all"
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
