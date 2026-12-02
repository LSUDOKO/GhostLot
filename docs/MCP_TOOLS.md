# ghostlot-mcp tools

Generated from `mcp/src/tools.ts`. Keep in sync (the `mcp-docs-sync` hook asks for this on every change).

The server speaks MCP over stdio and calls the GhostLot REST API at `GHOSTLOT_API_URL` (default `http://localhost:3000`). It holds no secrets.

| Tool             | Input                                                                                      | Returns                                                                                                                                                                      | REST equivalent                  |
| ---------------- | ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| `sheets_for`     | `lat` (-90..90), `lon` (-180..180)                                                         | Pre-1931 Sanborn editions covering the point; nearest covered area if none                                                                                                   | `GET /api/v1/sheets?lat=&lon=`   |
| `history_at`     | `lat`, `lon`, `radius_m` (optional, 1..400, default 150)                                   | Historic uses (label, category, year, distance, confidence, uncertain flag) with the LoC evidence crop URL; per-sheet status; `aiConfigured`                                 | `GET /api/v1/history?lat=&lon=`  |
| `haunting_score` | `address` (US street address, 1..200 chars)                                                | Score 0-100, level, every reason, disclaimer; `result: null` with `why` when there is no map reading                                                                         | `GET /api/v1/score?address=`     |
| `sweep`          | `bbox` = `[west, south, east, north]` in degrees (lon -180..180, lat -90..90; up to 2 km²) | Schools, kindergartens, daycares, playgrounds and parks (OpenStreetMap) ranked by Haunting Score, with reasons and sources; places without a map reading are listed unscored | `GET /api/v1/sweep?bbox=w,s,e,n` |

Tool descriptions as registered in code:

- `sheets_for` (Sanborn editions at a point): List the pre-1931 Sanborn fire-insurance map editions (Library of Congress, georeferenced by OldInsuranceMaps) that cover a point. When none do, returns the nearest covered area.
- `history_at` (What the old maps show): Historic uses read from the Sanborn sheets around a point (label, hazard category, year, distance, confidence), each with the Library of Congress crop it came from. Readings with confidence below 0.6 are marked uncertain. Old maps show past use, not proof of contamination.
- `haunting_score` (Haunting Score for an address): Geocode a US address and return its Haunting Score (0-100: calm, uneasy, haunted, cursed) with every contributing reason and the disclaimer. The score is null when there is no map reading. Screening tool, not a Phase I ESA or legal advice.
- `sweep` (Sensitive places on old polluting uses): Find schools, kindergartens, daycares, playgrounds and parks (OpenStreetMap) in a box of up to 2 km² and rank them by Haunting Score, with reasons and sources. Places without a map reading are listed unscored.

Also available over REST only: `GET /api/v1/epa?lat=&lon=&radius=` (EPA records, 10..1000 m).

Rate limits (per client IP, per server instance): 60 requests then 1 per second for `sheets` and `epa`; 10 requests then 1 per 6 seconds for `history` and `score`, which can call the paid model; 1 request then 1 per 120 seconds for `sweep`. Each sweep makes at most 60 model calls, and the server at most `MODEL_DAILY_BUDGET` (default 300) per day. Client IP is the `x-forwarded-for` entry `GHOSTLOT_TRUSTED_PROXY_HOPS` (default 1) from the right. Over the limit: HTTP 429 with `Retry-After`.

## Run it

```sh
cd mcp && npm install
GHOSTLOT_API_URL=http://localhost:3000 npm start   # stdio server
npm test                                            # MCP handshake and tool list
GHOSTLOT_API_URL=http://localhost:3000 npm run smoke # calls every tool against a running API
```

## Use it from Kiro

Add this to `.kiro/settings/mcp.json` (workspace) under `mcpServers`:

```json
"ghostlot": {
  "command": "node",
  "args": ["--experimental-strip-types", "--no-warnings", "mcp/src/server.ts"],
  "env": { "GHOSTLOT_API_URL": "http://localhost:3000" },
  "disabled": false
}
```
