import { listTasks } from "@/app/actions/tasks";
import { TasksView } from "@/components/delivery/tasks-view";
import { requireModule } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export default async function TasksPage({
  searchParams,
}: {
  searchParams: Promise<{ project?: string }>;
}) {
  await requireModule("tasks");
  const [res, params] = await Promise.all([listTasks(), searchParams]);

  if (!res.ok) {
    return (
      <div className="p-6 text-sm text-destructive">
        Failed to load tasks: {res.error}
      </div>
    );
  }

  return (
    <TasksView
      initialData={res.data}
      initialProjectId={params.project ?? null}
    />
  );
}
