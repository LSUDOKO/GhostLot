/**
 * F12 "Night Shift" work ledger: the conductor picks items, workers (reader,
 * validator, EPA matcher) report back, and the ledger records it. Pure, no I/O.
 * Kept free of imports so scripts can load it with Node's type stripping.
 */

export const MAX_ATTEMPTS = 3;

export type LedgerKind = "city_index" | "read_sheets" | "epa_recheck";
export type LedgerStatus = "queued" | "running" | "done" | "failed";

export type LedgerItem = {
  id: string;
  kind: LedgerKind;
  /** What to work on, e.g. "columbus-oh" or a watch-list lot id. */
  target: string;
  status: LedgerStatus;
  attempts: number;
  createdAt: string;
  updatedAt: string;
  note: string;
};

export type Ledger = { version: 1; items: LedgerItem[] };

const ALLOWED: Record<LedgerStatus, LedgerStatus[]> = {
  queued: ["running"],
  running: ["done", "failed"],
  failed: ["running"],
  done: [],
};

/** Oldest eligible item: queued or failed, with attempts left. */
export function nextItem(ledger: Ledger, kind?: LedgerKind): LedgerItem | null {
  let best: LedgerItem | null = null;
  for (const i of ledger.items) {
    if (kind !== undefined && i.kind !== kind) continue;
    const eligible =
      (i.status === "queued" || i.status === "failed") && i.attempts < MAX_ATTEMPTS;
    if (!eligible) continue;
    if (
      !best ||
      i.createdAt < best.createdAt ||
      (i.createdAt === best.createdAt && i.id < best.id)
    )
      best = i;
  }
  return best;
}

/** Move an item to a new status. Starting a run counts an attempt. Throws on invalid moves. */
export function transition(
  ledger: Ledger,
  id: string,
  to: LedgerStatus,
  now: string,
  note = "",
): Ledger {
  const item = ledger.items.find((i) => i.id === id);
  if (!item) throw new Error(`no ledger item ${id}`);
  if (!ALLOWED[item.status].includes(to))
    throw new Error(`cannot move ${id} from ${item.status} to ${to}`);
  if (to === "running" && item.attempts >= MAX_ATTEMPTS)
    throw new Error(`${id} has no attempts left`);
  return {
    ...ledger,
    items: ledger.items.map((i) =>
      i.id === id
        ? {
            ...i,
            status: to,
            attempts: i.attempts + (to === "running" ? 1 : 0),
            updatedAt: now,
            note,
          }
        : i,
    ),
  };
}
