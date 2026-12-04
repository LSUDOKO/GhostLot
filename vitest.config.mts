import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  resolve: { tsconfigPaths: true },
  test: {
    environment: "node",
    include: ["src/**/*.test.{ts,tsx}"],
    exclude: ["e2e/**", "node_modules/**"],
    setupFiles: ["./src/test/setup.ts"],
    // Property tests over the big sheet indexes can pass 5 s on a busy machine.
    testTimeout: 20_000,
    coverage: { provider: "v8", include: ["src/core/**"] },
  },
});
