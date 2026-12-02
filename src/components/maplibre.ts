import type * as MapLibre from "maplibre-gl";
import { installMaskedProtocol } from "./masked-tiles";

/** Served by scripts/copy-maplibre-worker.mjs (Turbopack does not bundle the worker). */
export const MAPLIBRE_WORKER_URL = "/maplibre/maplibre-gl-worker.mjs";

let loading: Promise<typeof MapLibre> | null = null;

/** Load MapLibre in the browser with the worker URL set once. */
export function loadMapLibre(): Promise<typeof MapLibre> {
  loading ??= import("maplibre-gl").then((ml) => {
    ml.setWorkerUrl(new URL(MAPLIBRE_WORKER_URL, window.location.origin).href);
    installMaskedProtocol(ml);
    return ml;
  });
  return loading;
}
