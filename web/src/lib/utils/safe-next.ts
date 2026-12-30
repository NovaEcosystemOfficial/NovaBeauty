/**
 * Accetta solo path interni assoluti come destinazione post-login.
 * Blocca URL esterni, protocol-relative (//host) e backslash trick.
 */
export function safeNextPath(next: string | null | undefined, fallback: string): string {
  if (!next) return fallback;
  if (!next.startsWith("/")) return fallback;
  if (next.startsWith("//") || next.startsWith("/\\")) return fallback;
  if (next.includes("\\")) return fallback;
  return next;
}
