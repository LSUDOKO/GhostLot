import { z } from "zod";
import type { Bounds } from "@/core/geo";
import type { Place, PlaceKind } from "@/core/sweep";
import { fetchJson, UpstreamError } from "./http";

/**
 * Public Overpass instances, tried in order. The main one often answers 502/504
 * when busy (seen on 2026-12-03 from Vercel), so a busy answer moves to the next.
 */
const OVERPASS = [
  "https://overpass-api.de/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
];

const Element = z.object({
  type: z.enum(["node", "way", "relation"]),
  id: z.number(),
  lat: z.number().optional(),
  lon: z.number().optional(),
  center: z.object({ lat: z.number(), lon: z.number() }).optional(),
  tags: z.record(z.string(), z.string()).default({}),
});
const Response = z.object({ elements: z.array(Element) });

function kindOf(tags: Record<string, string>): PlaceKind | null {
  const a = tags.amenity;
  if (a === "school" || a === "kindergarten" || a === "childcare") return a;
  const l = tags.leisure;
  if (l === "playground" || l === "park") return l;
  return null;
}

/** Schools, kindergartens, daycares, playgrounds and parks in a box (OpenStreetMap, ODbL). */
export async function sensitivePlaces(
  [w, s, e, n]: Bounds,
  limit: number,
): Promise<Place[]> {
  const bb = `${s},${w},${n},${e}`;
  const query = `[out:json][timeout:25];(nwr["amenity"~"^(school|kindergarten|childcare)$"](${bb});nwr["leisure"~"^(playground|park)$"](${bb}););out center tags ${limit};`;
  const started = Date.now();
  const load = (url: string) =>
    fetchJson("overpass", url, Response, {
      // Public instances queue requests; 37-39 s answers were measured on 2026-12-02.
      // All instances together get at most 90 s, so a sweep never hangs.
      timeoutMs: Math.max(5_000, 90_000 - (Date.now() - started)),
      init: {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ data: query }).toString(),
      },
    });
  let d: z.infer<typeof Response> | undefined;
  for (const [i, url] of OVERPASS.entries()) {
    try {
      d = await load(url);
      break;
    } catch (e) {
      // Busy, blocked or not JSON: try the next instance while time is left.
      if (i === OVERPASS.length - 1 || Date.now() - started > 80_000) throw e;
      console.warn(
        `[overpass] ${new URL(url).host}: ${e instanceof Error ? e.message : e}`,
      );
    }
  }
  if (!d) throw new UpstreamError("overpass", "no instance answered");
  const out: Place[] = [];
  for (const el of d.elements) {
    const kind = kindOf(el.tags);
    const lat = el.lat ?? el.center?.lat;
    const lon = el.lon ?? el.center?.lon;
    if (!kind || lat === undefined || lon === undefined) continue;
    out.push({
      id: `osm:${el.type}/${el.id}`,
      kind,
      name: el.tags.name ?? null,
      lat,
      lon,
    });
  }
  return out;
}
