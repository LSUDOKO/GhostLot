---
inclusion: always
---

# Structure

```
src/app/            Next.js routes and API route handlers (/api/v1/...)
src/components/     UI components (client components marked "use client")
src/core/           Pure, deterministic logic. fast-check properties live next to it (*.test.ts)
src/lib/            Adapters: geocoder, LoC IIIF, OIM tiles, EPA, Bedrock, cache
src/extract/        Map-reading prompt, JSON schema, golden samples
src/test/           Vitest setup and shared arbitraries
mcp/                ghostlot-mcp server (F11)
e2e/                Playwright specs
docs/               FEATURES.md, PLAN.md, KIRO_LOG.md, KIRO_WRITEUP.md
.kiro/              steering, specs, hooks, agents, settings (committed; never gitignored)
```

One spec per feature: `.kiro/specs/fNN-name/{requirements,design,tasks}.md`.
