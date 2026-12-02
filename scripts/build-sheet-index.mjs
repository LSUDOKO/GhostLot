#!/usr/bin/env node
// Builds src/lib/data/<locale>.sheets.json from OldInsuranceMaps.net public map pages.
//
// Why: OIM's catalogue API needs a key (docs/DATA_SOURCES.md). Each public map page
// (https://oldinsurancemaps.net/map/<volume>) embeds the georeferenced layers with
// their TileJSON, bounds and ground control points. We read only that public data.
// We never use the API key OIM embeds in its own page.
//
// Usage: node scripts/build-sheet-index.mjs columbus-oh sanborn06656_001 sanborn06656_002 ...
import fs from "node:fs/promises";
import path from "node:path";

const MAX_EDITION_YEAR = 1930; // keep in sync with src/core/disclaimer.ts
const UA = "GhostLot/0.1.0 (+https://github.com/LSUDOKO/GhostLot)";
const [locale, ...volumes] = process.argv.slice(2);
if (!locale || volumes.length === 0) {
  console.error("usage: build-sheet-index.mjs <locale-slug> <volume-id>...");
  process.exit(2);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchProps(volume) {
  const url = `https://oldinsurancemaps.net/map/${volume}`;
  const res = await fetch(url, { headers: { "User-Agent": UA } });
  if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`);
  const html = await res.text();
  const m = html.match(
    /<script id="map-props" type="application\/json">([\s\S]*?)<\/script>/,
  );
  if (!m) throw new Error(`${url}: map-props not found`);
  return JSON.parse(m[1]);
}

function bboxOf(polygon) {
  const ring = polygon.coordinates[0];
  const xs = ring.map((p) => p[0]);
  const ys = ring.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

const sheets = [];
const editions = [];
for (const volume of volumes) {
  const props = await fetchProps(volume);
  const map = props.MAP;
  const year = map.year;
  if (!Number.isInteger(year) || year > MAX_EDITION_YEAR) {
    console.error(`skip ${volume}: edition ${year} is after ${MAX_EDITION_YEAR}`);
    continue;
  }
  if (map.source?.abbreviation !== "LC") {
    console.error(`skip ${volume}: not a Library of Congress Sanborn volume`);
    continue;
  }
  const regions = new Map();
  for (const doc of map.documents) {
    for (const r of doc.regions ?? []) {
      regions.set(r.id, { region: r, doc });
    }
  }
  // Key maps and volume indexes cover the whole city at small scale. Only main-content
  // sheets show individual lots, so only they count as coverage.
  const excluded = new Set(
    (props.LAYERSETS ?? [])
      .filter((ls) => ls.id !== "main-content")
      .flatMap((ls) => ls.layers.map((l) => l.id)),
  );
  // OIM trims each sheet's margins with a per-layer mask polygon (lon/lat).
  // We clip tiles to it so neighbouring sheets do not cover each other.
  const masks = new Map();
  for (const ls of props.LAYERSETS ?? []) {
    if (ls.id !== "main-content") continue;
    for (const l of ls.layers) {
      if (!l.mask) continue;
      const geom = typeof l.mask === "string" ? JSON.parse(l.mask) : l.mask;
      if (geom?.type === "Polygon") masks.set(l.id, geom.coordinates[0]);
    }
  }
  let count = 0;
  for (const layer of map.item_lookup.georeferenced ?? []) {
    if (excluded.has(layer.id)) continue;
    const regionId = Number(
      layer.urls.georeference.match(/\/georeference\/(\d+)\//)?.[1],
    );
    const entry = regions.get(regionId);
    if (!entry) continue;
    const { region, doc } = entry;
    const [ox, oy] = bboxOf(region.boundary);
    const gcps = (layer.gcps_geojson?.features ?? []).map((f) => ({
      px: [f.properties.image[0], f.properties.image[1]],
      geo: [f.geometry.coordinates[0], f.geometry.coordinates[1]],
    }));
    const cog = layer.urls.cog;
    sheets.push({
      id: `oim-layer-${layer.id}`,
      volumeId: map.identifier,
      title: layer.title,
      city: props.LOCALE.display_name.split(",")[0].trim(),
      state: props.LOCALE.display_name.split(",")[1].trim(),
      year,
      page: region.page_number,
      bounds: layer.extent,
      tileUrl: `https://tiles.oldinsurancemaps.net/cog/tiles/WebMercatorQuad/{z}/{x}/{y}.png?tilesize=512&url=${encodeURIComponent(cog)}`,
      iiifInfo: doc.iiif_info,
      regionOffset: [ox, oy],
      regionSize: region.image_size,
      controlPoints: gcps,
      mask: masks.get(layer.id) ?? null,
      sourceUrl: `https://oldinsurancemaps.net/layer/${layer.id}`,
      locItemUrl: map.source_item_url,
    });
    count++;
  }
  editions.push({ volumeId: map.identifier, title: map.title, year, layers: count });
  console.error(`${volume}: ${map.title}: ${count} georeferenced sheets`);
  await sleep(1500); // be polite to OIM
}

const out = {
  locale,
  generatedAt: new Date().toISOString(),
  source: "https://oldinsurancemaps.net (public map pages)",
  attribution: "OldInsuranceMaps; LOC",
  editions,
  sheets,
};
const file = path.join("src", "lib", "data", `${locale}.sheets.json`);
await fs.mkdir(path.dirname(file), { recursive: true });
await fs.writeFile(file, JSON.stringify(out) + "\n");
console.error(`wrote ${file}: ${sheets.length} sheets`);
