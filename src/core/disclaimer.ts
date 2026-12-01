/** Must appear next to every Haunting Score (see .kiro/steering/data-ethics.md). */
export const DISCLAIMER =
  "Screening tool, not a Phase I ESA or legal advice. Talk to a professional.";

/** ASTM E1527-21 screening uses sheets in the US public domain: published 1930 or earlier. */
export const MAX_EDITION_YEAR = 1930;

export function isPublicDomainEdition(year: number): boolean {
  return Number.isInteger(year) && year <= MAX_EDITION_YEAR;
}

export function filterPublicDomainEditions<T extends { year: number }>(sheets: T[]): T[] {
  return sheets.filter((s) => isPublicDomainEdition(s.year));
}
