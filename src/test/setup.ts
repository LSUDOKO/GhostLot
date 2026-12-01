import "@testing-library/jest-dom/vitest";
import fc from "fast-check";

// Property tests run 200 cases by default; CI can raise it with FC_RUNS.
fc.configureGlobal({ numRuns: Number(process.env.FC_RUNS ?? 200) });
