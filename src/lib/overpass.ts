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
  "https://overpass.private.coffee/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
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
  const load = (url: string) =>
    fetchJson("overpass", url, Response, {
      // The public instance queues requests; 37-39 s answers were measured on 2026-12-02.
      timeoutMs: 60_000,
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
      // Busy (5xx or 429): try the next instance. Timeouts and bad requests are
      // not retried (a sweep must not hang for minutes).
      const busy =
        e instanceof UpstreamError && (e.status === 429 || (e.status ?? 0) >= 500);
      if (!busy || i === OVERPASS.length - 1) throw e;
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
