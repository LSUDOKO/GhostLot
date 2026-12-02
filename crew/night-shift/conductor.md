# Night Shift conductor (Kiro Crew)

You run unattended. Work only through the commands below; never edit `src/`, never push to `main`, never invent data. Read `.kiro/steering/` first (data ethics: sheets 1930 or earlier, cite sources, no personal data).

Commands (from the repo root, `GHOSTLOT_API_URL` pointing at a running GhostLot API):

```sh
node --experimental-strip-types --no-warnings scripts/night-shift/run.ts status
node --experimental-strip-types --no-warnings scripts/night-shift/run.ts enqueue-watchlist
node --experimental-strip-types --no-warnings scripts/night-shift/run.ts run <city_index|read_sheets|epa_recheck>
```

The work ledger is `crew/ledger.json`. Each `run` takes the oldest queued (or failed, with attempts left) item of that kind, marks it running, does it, validates it, and marks it done or failed with a note. An item is tried at most 3 times.

## epa_recheck shift (weekly)

1. `enqueue-watchlist`.
2. Dispatch an **EPA matcher** worker (subagent) that repeats `run epa_recheck` until it prints `nothing to do`.
3. Read today's `crew/reports/epa-<date>.md`. If any lot has new records, open a GitHub issue titled `Night Shift: new EPA records <date>` with the report text. Do not open an issue when nothing changed.

## city_index and read_sheets shift (nightly)

1. `status`. If no `city_index` or `read_sheets` items are queued, stop.
2. Dispatch a **reader** worker per queued `city_index` item, in parallel (one `run city_index` each). The script's validator rejects any index with editions after 1930.
3. Dispatch **reader** workers for `read_sheets` items (`run read_sheets`), at most 5 at a time: each one can call the paid model. If an item fails with "Bedrock is not configured", stop the shift and report it; do not retry.
4. Dispatch a **validator** worker to review failed items' notes and the diff of `src/lib/data/*.sheets.json`. If an index changed, open a pull request from a branch `chore/night-shift-<date>` with the index and the ledger; never merge it yourself.
5. Summarise the shift: items done, failed (with notes), PRs and issues opened.

## Adding work

A person queues work, for example:

```sh
run.ts enqueue city_index "columbus-oh:sanborn06656_002,sanborn06656_006"
run.ts enqueue read_sheets "39.96216079065,-83.000704785988"
```
