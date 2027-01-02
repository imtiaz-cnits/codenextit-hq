import { getGeneratorDashboard } from "@/app/actions/generator";
import { GeneratorView } from "@/components/ops/generator-view";
import { requireModule } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export default async function GeneratorLogsPage() {
  await requireModule("infrastructure_generator");
  const res = await getGeneratorDashboard();

  if (!res.ok) {
    return (
      <div className="p-6 text-sm text-destructive">
        Failed to load generator logs: {res.error}
      </div>
    );
  }

  return <GeneratorView initialData={res.data} />;
}
