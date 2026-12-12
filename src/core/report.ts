import { DISCLAIMER } from "./disclaimer";
import { PROGRAM_LABEL, type EpaRecordAt } from "./epa";
import { HAZARD_LABELS } from "./hazard";
import type { HauntingScore } from "./score";

export type LotReportInput = {
  address: string;
  /** Edition years of the old maps that cover the lot. */
  editions: number[];
  score: HauntingScore | null;
  /** EPA records near the lot, nearest first. */
  epa: EpaRecordAt[];
  generatedAt: Date;
};

const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );

const meters = (d: number) => (d === 0 ? "on the lot" : `${Math.round(d)} m away`);

/** A one-page, self-contained HTML report a buyer or renter can save, print or share. */
export function buildLotReport(r: LotReportInput): string {
  const years = r.editions.length
    ? `${Math.min(...r.editions)}–${Math.max(...r.editions)} (${r.editions.length} editions)`
    : "none";
  const verdict = r.score
    ? `<p class="big">${r.score.score} / 100 · ${esc(r.score.level)}</p>`
    : `<p>No score: the old maps for this lot could not be read.</p>`;
  const uses =
    r.score && r.score.reasons.length
      ? `<ul>${r.score.reasons
          .map(
            (x) =>
              `<li>${esc(HAZARD_LABELS[x.category])} (“${esc(x.label)}”), ${meters(x.distanceMeters)}, ${x.years.length > 1 ? `${x.years[0]}–${x.years.at(-1)}` : x.years[0]}, confidence ${x.confidence.toFixed(2)}${x.epaMatch ? `, ${esc(x.epaMatch)}` : ""}: +${x.points}</li>`,
          )
          .join("")}</ul>`
      : "<p>No high-concern past uses were found on the maps read.</p>";
  const epa = r.epa.length
    ? `<ul>${r.epa
        .slice(0, 15)
        .map(
          (e) =>
            `<li>${esc(PROGRAM_LABEL[e.program])}: ${esc(e.name)}, ${esc(e.address)} (${esc(e.status)}), ${meters(e.distanceMeters)}${e.locationApproximate ? ", location approximate" : ""} · <a href="${esc(e.url)}">source</a></li>`,
        )
        .join("")}</ul>`
    : "<p>No EPA records found within 400 m.</p>";

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>GhostLot Lot History Report: ${esc(r.address)}</title>
<style>body{font:15px/1.5 system-ui,sans-serif;max-width:760px;margin:2rem auto;padding:0 1rem;color:#1c1917}h1{margin:0}h2{border-bottom:1px solid #d6d3d1;margin-top:1.6rem}.big{font-size:1.8rem;font-weight:700}.note{border:1px solid #78716c;padding:.75rem;border-radius:6px}small{color:#57534e}</style></head><body>
<h1>Lot History Report</h1><p><strong>${esc(r.address)}</strong><br><small>Generated ${esc(r.generatedAt.toISOString().slice(0, 10))} by GhostLot</small></p>
<h2>Haunting Score</h2>${verdict}
<h2>Past uses read from the old maps</h2><p>Sanborn fire-insurance maps covering this lot: ${years}.</p>${uses}
<h2>Nearby EPA records</h2>${epa}
<h2>Next steps</h2><ul><li>Ask the seller or landlord about underground storage tanks, a Phase I Environmental Site Assessment, or soil testing.</li><li>A licensed environmental professional can do a Phase I ESA (ASTM E1527-21).</li><li>Ask your state environmental agency for records on this address.</li></ul>
<p class="note">${esc(DISCLAIMER)}</p></body></html>`;
}
