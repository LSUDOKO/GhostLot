import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import type { z } from "zod";

/**
 * Small JSON file cache for paid or slow results (model extractions).
 * Directory: GHOSTLOT_CACHE_DIR or .cache/ghostlot. A database replaces this
 * when DATABASE_URL is set up for deploy.
 */
const dir = () =>
  process.env.GHOSTLOT_CACHE_DIR || path.join(process.cwd(), ".cache", "ghostlot");

function fileFor(ns: string, key: string) {
  const h = createHash("sha256").update(key).digest("hex").slice(0, 32);
  return path.join(dir(), ns, `${h}.json`);
}

export async function cacheGet<S extends z.ZodType>(
  ns: string,
  key: string,
  schema: S,
): Promise<z.infer<S> | null> {
  try {
    const raw = JSON.parse(await readFile(fileFor(ns, key), "utf8"));
    if (raw?.key !== key) return null;
    const r = schema.safeParse(raw.value);
    return r.success ? r.data : null;
  } catch {
    return null;
  }
}

export async function cachePut(ns: string, key: string, value: unknown): Promise<void> {
  const f = fileFor(ns, key);
  await mkdir(path.dirname(f), { recursive: true });
  const tmp = `${f}.${process.pid}.tmp`;
  await writeFile(tmp, JSON.stringify({ key, savedAt: new Date().toISOString(), value }));
  await rename(tmp, f);
}
