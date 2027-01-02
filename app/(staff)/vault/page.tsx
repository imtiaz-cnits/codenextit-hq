import { getVaultWorkspace } from "@/app/actions/vault";
import { VaultView } from "@/components/vault/vault-view";
import { requireModule } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export default async function VaultPage() {
  await requireModule("vault");
  const res = await getVaultWorkspace();

  if (!res.ok) {
    return (
      <div className="p-6 text-sm text-destructive">
        Failed to load password vault: {res.error}
      </div>
    );
  }

  return <VaultView initialData={res.data} />;
}
