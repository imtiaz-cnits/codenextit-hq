import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getProjectHubWorkspace } from "@/app/actions/project-hub";
import { ProjectHubWorkspace } from "@/components/delivery/hub/project-hub-workspace";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { requireModule } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export default async function ProjectHubWorkspacePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireModule("projects");
  const { id } = await params;
  const res = await getProjectHubWorkspace(id);

  if (!res.ok) {
    return (
      <Card className="bg-card border-primary/14">
        <CardContent className="p-8 text-center space-y-4">
          <p className="text-sm font-semibold text-destructive">{res.error}</p>
          <Button asChild variant="outline" className="rounded-xl">
            <Link href="/projects">
              <ArrowLeft className="h-4 w-4 mr-1.5" />
              Back to Project Hub
            </Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return <ProjectHubWorkspace initialData={res.data} />;
}
