# ghostlot-mcp tools

Generated from `mcp/src/tools.ts`. Keep in sync (the `mcp-docs-sync` hook asks for this on every change).

The server speaks MCP over stdio and calls the GhostLot REST API at `GHOSTLOT_API_URL` (default `http://localhost:3000`). It holds no secrets.

| Tool             | Input                                                    | Returns                                                                                                                                      | REST equivalent                 |
| ---------------- | -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| `sheets_for`     | `lat` (-90..90), `lon` (-180..180)                       | Pre-1931 Sanborn editions covering the point; nearest covered area if none                                                                   | `GET /api/v1/sheets?lat=&lon=`  |
| `history_at`     | `lat`, `lon`, `radius_m` (optional, 1..400, default 150) | Historic uses (label, category, year, distance, confidence, uncertain flag) with the LoC evidence crop URL; per-sheet status; `aiConfigured` | `GET /api/v1/history?lat=&lon=` |
| `haunting_score` | `address` (US street address, 1..200 chars)              | Score 0-100, level, every reason, disclaimer; `result: null` with `why` when there is no map reading                                         | `GET /api/v1/score?address=`    |

Also available over REST only: `GET /api/v1/epa?lat=&lon=&radius=` (EPA records, 10..1000 m).

Rate limits (per client IP, per server instance): 60 requests then 1 per second for `sheets` and `epa`; 10 requests then 1 per 6 seconds for `history` and `score`, which can call the paid model. Over the limit: HTTP 429 with `Retry-After`.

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
