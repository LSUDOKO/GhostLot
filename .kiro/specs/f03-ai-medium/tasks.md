# F3 AI "Medium": tasks

- [x] 1. Properties for classifier, box clamping, crops, reading (written before the code)
- [x] 2. `src/core/hazard.ts`, `box.ts`, `reading.ts`
- [x] 3. Prompt, zod schema, parse with retry once
- [x] 4. Bedrock adapter (env credentials only), IIIF, JPEG size, file cache
- [x] 5. `GET /api/v1/history`, HistoryPanel with evidence crops and the unconfigured state
- [x] 6. Playwright (unconfigured path, real LoC crops) and axe
- [ ] 7. Live run against Bedrock and golden samples. Blocked: needs an IAM user limited to `bedrock:InvokeModel` and `BEDROCK_MODEL_ID` in `.env.local`
- [ ] 8. Human check of golden labels (`reviewedByHuman` in `src/extract/golden/samples.json`)
