import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Copied from node_modules by scripts/copy-maplibre-worker.mjs.
    "public/maplibre/**",
    // Brand artwork source, built with the anidoodle engine (see docs/brand/BRAND.md).
    "docs/brand/source/**",
  ]),
]);

export default eslintConfig;
