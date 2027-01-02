import { listProjects } from "@/app/actions/projects";
import { ProjectsView } from "@/components/delivery/projects-view";
import { requireModule } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export default async function ProjectsPage() {
  await requireModule("projects");
  const res = await listProjects();

  if (!res.ok) {
    return (
      <div className="p-6 text-sm text-destructive">
        Failed to load projects: {res.error}
      </div>
    );
  }

  return <ProjectsView initialData={res.data} />;
}
