import { revalidatePath } from "next/cache";

/**
 * Revalidates every route in the unified billing suite so DUE balances,
 * license states, and next billing dates stay 100% consistent across pages.
 */
export function revalidateBillingSuite(extraPaths: string[] = []): void {
  revalidatePath("/finance/invoices");
  revalidatePath("/billing/services");
  revalidatePath("/billing/licenses");
  revalidatePath("/dashboard");
  revalidatePath("/portal");
  revalidatePath("/portal/invoices");
  for (const p of extraPaths) {
    revalidatePath(p);
  }
}
