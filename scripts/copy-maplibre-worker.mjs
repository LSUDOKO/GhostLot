// Turbopack does not emit MapLibre's module worker, which MapLibre resolves
// relative to its own bundle. Serve the installed copy from /public instead
// (see setWorkerUrl in src/components/maplibre.ts). Runs before dev and build.
import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
const dist = dirname(require.resolve("maplibre-gl/package.json"));
mkdirSync("public/maplibre", { recursive: true });
copyFileSync(
  join(dist, "dist/maplibre-gl-worker.mjs"),
  "public/maplibre/maplibre-gl-worker.mjs",
);
console.log("copied maplibre-gl-worker.mjs to public/maplibre/");
