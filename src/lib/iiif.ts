import type { PxBox } from "@/core/box";
import { USER_AGENT, UpstreamError } from "./http";

/** Longest edge sent to the vision model (Claude downsizes above ~1568 px anyway). */
export const MODEL_IMAGE_MAX = 1500;

/** IIIF Image API base for a sheet (its info.json URL without the suffix). */
export function iiifBase(infoUrl: string): string {
  return infoUrl.replace(/\/info\.json$/, "");
}

/** IIIF URL for a full-image pixel region, scaled to fit `max` px. */
export function iiifRegionUrl(infoUrl: string, region: PxBox, max: number): string {
  const [x, y, w, h] = region.map(Math.round);
  return `${iiifBase(infoUrl)}/${x},${y},${w},${h}/!${max},${max}/0/default.jpg`;
}

/** Fetch a JPEG crop from tile.loc.gov. */
export async function fetchIiifJpeg(url: string): Promise<Uint8Array> {
  if (!url.startsWith("https://tile.loc.gov/")) throw new Error("not a LoC IIIF URL");
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "image/jpeg" },
      signal: AbortSignal.timeout(20_000),
    });
  } catch (e) {
    throw new UpstreamError(
      "loc_iiif",
      e instanceof Error ? e.message : "request failed",
    );
  }
  if (!res.ok) throw new UpstreamError("loc_iiif", `HTTP ${res.status}`, res.status);
  return new Uint8Array(await res.arrayBuffer());
}
