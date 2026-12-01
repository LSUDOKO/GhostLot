export const MAX_ADDRESS_LENGTH = 200;

/** Canonical form used for caching and comparison. Idempotent. */
export function normalizeAddress(input: string): string {
  let s = input.replace(/\s+/g, " ").trim().toUpperCase();
  // Strip trailing punctuation, then whitespace exposed by it, until stable.
  for (;;) {
    const next = s.replace(/[\s.,;:]+$/u, "");
    if (next === s) break;
    s = next;
  }
  return s;
}

export function isValidAddress(input: string): boolean {
  const n = normalizeAddress(input);
  return n.length >= 1 && n.length <= MAX_ADDRESS_LENGTH;
}
