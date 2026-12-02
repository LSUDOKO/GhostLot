# F11 ghostlot-mcp and public API: requirements

Source: docs/FEATURES.md F11.

1. THE SYSTEM SHALL expose REST endpoints under `/api/v1`: `sheets` (address or lat/lon), `history`, `epa`, `score` (address or lat/lon).
2. THE SYSTEM SHALL rate-limit every endpoint per client and answer 429 with `Retry-After` when over the limit. Endpoints that can call the paid model have a tighter limit.
3. THE SYSTEM SHALL provide an MCP server (`ghostlot-mcp`, stdio) with tools `sheets_for(lat, lon)`, `history_at(lat, lon, radius_m?)`, `haunting_score(address)`, and `sweep(bbox)` once F7 exists.
4. THE MCP server SHALL call the REST API and hold no secrets; tool inputs SHALL be validated (zod).
5. THE score response SHALL include every reason and the disclaimer, and SHALL be null with a reason when there is no map reading.
6. Tool docs (`docs/MCP_TOOLS.md`) SHALL match the tool definitions.

## Properties (fast-check)

- Token bucket: over any window, allowed requests <= capacity + refill x window; a fresh bucket allows exactly `capacity` at one instant.
