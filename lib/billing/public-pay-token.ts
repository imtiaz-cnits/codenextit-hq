import { hmacSha256Hex, timingSafeStringEqual } from "./helpers";

function resolvePublicPaySecret(): string | null {
  const secret =
    process.env.LICENSE_WEBHOOK_SECRET?.trim() ||
    process.env.BETTER_AUTH_SECRET?.trim() ||
    "";
  return secret.length > 0 ? secret : null;
}

/**
 * Generates a deterministic HMAC-SHA256 hex token authorizing zero-login
 * public viewing and payment-proof submission for a single invoice ID.
 * Returns null if neither LICENSE_WEBHOOK_SECRET nor BETTER_AUTH_SECRET is configured.
 */
export function createPublicInvoicePayToken(invoiceId: string): string | null {
  const secret = resolvePublicPaySecret();
  if (!secret || !invoiceId.trim()) return null;
  return hmacSha256Hex(secret, `public-invoice-pay:${invoiceId.trim()}`);
}

/**
 * Constant-time verification of a public invoice payment token.
 */
export function verifyPublicInvoicePayToken(invoiceId: string, token: string): boolean {
  const normalizedToken = token.trim().toLowerCase();
  if (!normalizedToken || !/^[0-9a-f]{64}$/.test(normalizedToken)) {
    return false;
  }
  const expected = createPublicInvoicePayToken(invoiceId);
  if (!expected) return false;
  return timingSafeStringEqual(normalizedToken, expected.toLowerCase());
}

/**
 * Builds the full zero-login signed payment URL for an invoice.
 * Returns null when NEXT_PUBLIC_APP_URL or the signing secret is unset.
 */
export function buildPublicInvoicePayUrl(invoiceId: string): string | null {
  const baseUrl = (process.env.NEXT_PUBLIC_APP_URL ?? "").trim().replace(/\/+$/, "");
  if (!baseUrl) return null;
  const token = createPublicInvoicePayToken(invoiceId);
  if (!token) return null;
  return `${baseUrl}/pay/invoice/${encodeURIComponent(invoiceId)}?token=${token}`;
}
