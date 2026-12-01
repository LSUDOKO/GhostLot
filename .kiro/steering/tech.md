---
inclusion: always
---

# Tech

- Next.js (App Router) + TypeScript (strict) + Tailwind. This Next.js version differs from older releases: read `node_modules/next/dist/docs/` before writing Next code (see AGENTS.md).
- Map: MapLibre GL JS. 3D/AR/VR: React Three Fiber + three.js + WebXR.
- Validation at every trust boundary with zod (API input, model output, upstream responses).
- Pure logic lives in `src/core/**` with no I/O and no framework imports. I/O adapters live in `src/lib/**`.
- Tests: Vitest + fast-check for core logic (required), Playwright for user flows, axe for accessibility.
- Secrets only from environment variables. Document every variable in `.env.example`. Never log secrets.
- Outbound requests send a descriptive `User-Agent: GhostLot/<version> (+https://github.com/LSUDOKO/GhostLot)` and respect upstream rate limits.
- Commands: `npm run lint`, `npm run typecheck`, `npm test`, `npm run e2e`, `npm run build`. All must pass before a PR is opened.
