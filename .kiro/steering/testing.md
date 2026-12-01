---
inclusion: fileMatch
fileMatchPattern: "**/*.{test,spec}.{ts,tsx}"
---

# Testing

- Core logic in `src/core/**` requires fast-check properties, written before the code. The properties for each feature are listed in `docs/FEATURES.md`.
- Never weaken or delete a failing property to get green. If a property fails, find the cause. Log real finds (failing input, cause, fix) in `docs/KIRO_LOG.md`.
- Use real data in golden samples (real LoC crops with hand-checked labels). No invented fixtures labelled as real.
- Playwright covers the user flow of each feature. axe must report zero violations on every page.
- Do not mock the thing under test. Mock only the network edge, and say so in the test name.
