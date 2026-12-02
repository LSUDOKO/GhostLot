# Kiro Crew "Night Shift" (F12)

Background bots that keep GhostLot's data fresh:

| Role        | What it does                                                                     | Command                             |
| ----------- | -------------------------------------------------------------------------------- | ----------------------------------- |
| Conductor   | Picks work from the ledger, dispatches workers, opens issues/PRs, summarises     | `night-shift/conductor.md`          |
| Reader      | Builds a city's sheet index; reads a lot's sheets through the API (Bedrock)      | `run city_index`, `run read_sheets` |
| Validator   | Rejects indexes with editions after 1930 and readings that failed; reviews diffs | built into `run`; conductor step 4  |
| EPA matcher | Weekly: compares each watched lot's EPA records with the last snapshot           | `run epa_recheck`                   |

- Work ledger: `crew/ledger.json` (pure logic and properties in `src/core/ledger.ts`).
- Watch list: `crew/watchlist.json` (public places or demo lots only).
- Snapshots and reports: `crew/state/`, `crew/reports/`.
- Worker commands: `scripts/night-shift/run.ts`.

## Install on a Crew machine

Kiro Crew keeps schedules in `~/.kiro/crew/crons.json`, not in the repo ([docs](https://kiro.dev/docs/crew/features/cron.md)). With the Crew Gateway running:

```sh
export GHOSTLOT_API_URL=https://<your deploy>   # or http://localhost:3000
crew/install.sh
```

This adds two cron jobs (weekly EPA recheck, nightly coverage) whose prompt points the conductor at `crew/night-shift/conductor.md`. Workers run as Crew subagents. Steering in `.kiro/steering/` applies to every Crew session started in this workspace.

Limits: `read_sheets` needs Bedrock on the API (fails with a clear note otherwise); every model call costs credits, so the conductor caps it at 5 parallel readers, and the API's daily `MODEL_DAILY_BUDGET` still applies.
