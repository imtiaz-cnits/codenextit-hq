import { getNotesWorkspace } from "@/app/actions/notes";
import { NotesWorkspace } from "@/components/notes/notes-workspace";
import { requireModule } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export default async function NotesPage() {
  await requireModule("notes");
  const res = await getNotesWorkspace();

  if (!res.ok) {
    return (
      <div className="p-6 text-sm text-destructive">
        Failed to load notes workspace: {res.error}
      </div>
    );
  }

  return <NotesWorkspace initialData={res.data} />;
}
