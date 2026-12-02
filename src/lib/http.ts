import type { z } from "zod";

export const APP_VERSION = "0.1.0";
/** Contact shown to upstreams (GHOSTLOT_CONTACT); control characters are stripped. */
const CONTACT = (
  process.env.GHOSTLOT_CONTACT || "https://github.com/LSUDOKO/GhostLot"
).replace(/[^\x20-\x7e]/g, "");
export const USER_AGENT = `GhostLot/${APP_VERSION} (+${CONTACT})`;

export class UpstreamError extends Error {
  constructor(
    public readonly upstream: string,
    message: string,
    public readonly status?: number,
  ) {
    super(`${upstream}: ${message}`);
    this.name = "UpstreamError";
  }
}

type FetchOpts = { timeoutMs?: number; init?: RequestInit };

/** GET/POST JSON from an upstream with our User-Agent and a timeout, then validate with zod. */
export async function fetchJson<S extends z.ZodType>(
  upstream: string,
  url: string,
  schema: S,
  { timeoutMs = 8000, init }: FetchOpts = {},
): Promise<z.infer<S>> {
  let res: Response;
  try {
    res = await fetch(url, {
      ...init,
      headers: { "User-Agent": USER_AGENT, Accept: "application/json", ...init?.headers },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (e) {
    throw new UpstreamError(upstream, e instanceof Error ? e.message : "request failed");
  }
  if (!res.ok) throw new UpstreamError(upstream, `HTTP ${res.status}`, res.status);
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    throw new UpstreamError(upstream, "response was not JSON");
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) throw new UpstreamError(upstream, "unexpected response shape");
  return parsed.data;
}
