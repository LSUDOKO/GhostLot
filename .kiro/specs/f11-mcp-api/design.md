# F11 ghostlot-mcp and public API: design

- `src/core/ratelimit.ts` (pure token bucket), `src/lib/ratelimit.ts` (in-memory map per route and client IP; first `x-forwarded-for` entry). Per instance only: a shared store is needed if deployed with many instances.
- `src/lib/score-service.ts`: history + EPA + `matchHazardsToEpa` + `hauntingScore`, the same code path as the browser.
- `src/lib/point-query.ts`: `?address=` or `?lat=&lon=`.
- `mcp/`: separate package (`@modelcontextprotocol/sdk`, zod). `src/tools.ts` defines tools; `src/server.ts` registers them on a stdio transport; `src/server.test.ts` does the handshake and `tools/list`; `src/smoke.ts` calls every tool against a running API.
