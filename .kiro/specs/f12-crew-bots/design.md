# F12 Night Shift: design

Kiro Crew keeps schedules in `~/.kiro/crew/crons.json` on the machine running the Crew Gateway, not in the repo (kiro.dev/docs/crew/features/cron.md). The repo therefore holds:

- `crew/night-shift/conductor.md`: the conductor's instructions (the cron prompt points to it). Workers are Crew subagents.
- `scripts/night-shift/run.ts`: deterministic worker commands (`status`, `enqueue`, `enqueue-watchlist`, `run <kind>`), Node type stripping, importing `src/core/ledger.ts`.
- `crew/ledger.json`, `crew/watchlist.json`, `crew/state/`, `crew/reports/`.
- `crew/install.sh`: `kirocrew cron add` for the two jobs; run by the owner on the Crew machine.
- `src/core/ledger.ts`: pure ledger with properties.
