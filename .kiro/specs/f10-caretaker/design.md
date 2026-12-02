# F10 The Caretaker: design

- `src/core/narration.ts`: `narrationScript(input) -> Line[]`, each line `{ text, refs }`. Templates only; values come from the input. Up to five confident hazard readings, nearest first; EPA summary (exact locations only); score; disclaimer.
- `src/components/CaretakerPanel.tsx`: captions list (always visible, `aria-current` on the spoken line, `aria-live` mirror), Play/Restart/Stop with `speechSynthesis` (rate 0.92, pitch 0.8).
- Polly is not wired: it needs AWS credentials, which are blocked (see F3). When they exist, add `GET /api/v1/speech` (Polly `SynthesizeSpeech`, neural voice) and play its audio with the same captions.
