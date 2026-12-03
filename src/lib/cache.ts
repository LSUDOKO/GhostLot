import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { get, put } from "@vercel/blob";
import type { z } from "zod";

/**
 * Small JSON cache for paid or slow results (model extractions).
 * Deployed on Vercel with a connected private Blob store (BLOB_STORE_ID or
 * BLOB_READ_WRITE_TOKEN): entries live in the store, so they survive deploys
 * and are shared by every instance. Otherwise: JSON files in
 * GHOSTLOT_CACHE_DIR or .cache/ghostlot.
 */
const dir = () =>
  process.env.GHOSTLOT_CACHE_DIR ||
  path.join(/* turbopackIgnore: true */ process.cwd(), ".cache", "ghostlot");

const blobStore = () =>
  !!(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN);

const fileFor = (name: string) => path.join(dir(), name);

function nameFor(ns: string, key: string) {
  const h = createHash("sha256").update(key).digest("hex").slice(0, 32);
  return `${ns}/${h}.json`;
}

async function readRaw(name: string): Promise<string | null> {
  if (!blobStore()) return readFile(fileFor(name), "utf8");
  const r = await get(`cache/${name}`, { access: "private" });
  if (!r || r.statusCode !== 200) return null;
  return new Response(r.stream).text();
}

export async function cacheGet<S extends z.ZodType>(
  ns: string,
  key: string,
  schema: S,
): Promise<z.infer<S> | null> {
  try {
    const text = await readRaw(nameFor(ns, key));
    if (!text) return null;
    const raw = JSON.parse(text);
    if (raw?.key !== key) return null;
    const r = schema.safeParse(raw.value);
    return r.success ? r.data : null;
  } catch {
    return null;
  }
}

export async function cachePut(ns: string, key: string, value: unknown): Promise<void> {
  const name = nameFor(ns, key);
  const body = JSON.stringify({ key, savedAt: new Date().toISOString(), value });
  if (blobStore()) {
    await put(`cache/${name}`, body, {
      access: "private",
      contentType: "application/json",
      addRandomSuffix: false,
      allowOverwrite: true,
    });
    return;
  }
  const f = fileFor(name);
  await mkdir(path.dirname(f), { recursive: true });
  const tmp = `${f}.${process.pid}.tmp`;
  await writeFile(tmp, body);
  await rename(tmp, f);
}
