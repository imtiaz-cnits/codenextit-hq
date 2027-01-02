import { Skeleton } from "@/components/ui/skeleton";

export default function ProjectHubWorkspaceLoading() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-28 w-full rounded-2xl" />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Skeleton className="h-[68vh] lg:col-span-7 xl:col-span-8 rounded-2xl" />
        <Skeleton className="h-[68vh] lg:col-span-5 xl:col-span-4 rounded-2xl" />
      </div>
    </div>
  );
}
