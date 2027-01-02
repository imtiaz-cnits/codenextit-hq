const PROJECT_TAG_REGEX = /\[\[project:([0-9a-fA-F-]{36})\]\]/i;

/**
 * Extracts an explicitly linked projectId stored as a non-destructive metadata tag
 * inside ClientDomain.notes, alongside the clean human-readable notes text.
 */
export function parseDomainProjectLink(rawNotes: string | null | undefined): {
  projectId: string | null;
  cleanNotes: string;
} {
  if (!rawNotes) return { projectId: null, cleanNotes: "" };
  const match = rawNotes.match(PROJECT_TAG_REGEX);
  const projectId = match ? match[1] : null;
  const cleanNotes = rawNotes
    .replace(PROJECT_TAG_REGEX, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { projectId, cleanNotes };
}

/**
 * Encodes an optional projectId tag into ClientDomain.notes cleanly so live deployments
 * work dynamically with zero destructive database schema migrations.
 */
export function encodeDomainProjectLink(
  notes: string | null | undefined,
  projectId: string | null | undefined
): string | null {
  const { cleanNotes } = parseDomainProjectLink(notes);
  const pid = (projectId ?? "").trim();
  if (!pid) {
    return cleanNotes.length > 0 ? cleanNotes : null;
  }
  const tag = `[[project:${pid}]]`;
  return cleanNotes.length > 0 ? `${tag}\n${cleanNotes}` : tag;
}
