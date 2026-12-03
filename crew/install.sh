#!/bin/sh
# Registers the GhostLot Night Shift schedules with Kiro Crew on THIS machine.
# Crew stores schedules in ~/.kiro/crew/crons.json (not in the repo); run this yourself
# after `kirocrew setup`, with the Gateway running and GHOSTLOT_API_URL reachable.
# Docs: https://kiro.dev/docs/crew/features/cron.md
set -eu
REPO=$(cd "$(dirname "$0")/.." && pwd)
command -v kirocrew >/dev/null || { echo "kirocrew not found: install Kiro Crew first"; exit 1; }
API=${GHOSTLOT_API_URL:-https://ghostlot-nu.vercel.app}

kirocrew cron add "ghostlot-epa-recheck" \
  "You are the GhostLot Night Shift conductor. Follow $REPO/crew/night-shift/conductor.md for the epa_recheck shift. Run every command with GHOSTLOT_API_URL=$API." \
  --project-path "$REPO" --cron "0 3 * * 1" --timezone "America/New_York" --timeout-secs 3600

kirocrew cron add "ghostlot-coverage" \
  "You are the GhostLot Night Shift conductor. Follow $REPO/crew/night-shift/conductor.md for the city_index and read_sheets shift. Run every command with GHOSTLOT_API_URL=$API." \
  --project-path "$REPO" --cron "0 2 * * *" --timezone "America/New_York" --timeout-secs 7200

echo "Registered. List with: kirocrew cron list"
