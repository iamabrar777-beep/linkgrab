import { readdir, rm, stat } from "node:fs/promises";
import path from "node:path";
import { config } from "./config";

export const jobDir = (id: string) => path.join(config.STORAGE_DIR, id);

export function isInsideStorage(p: string): boolean {
  return path.resolve(p).startsWith(path.resolve(config.STORAGE_DIR) + path.sep);
}

/** Delete job folders older than FILE_TTL_MINUTES. Returns how many were removed. */
export async function cleanupExpired(now = Date.now()): Promise<number> {
  let names: string[];
  try {
    names = await readdir(config.STORAGE_DIR);
  } catch {
    return 0;
  }
  let removed = 0;
  for (const name of names) {
    const p = path.join(config.STORAGE_DIR, name);
    try {
      const s = await stat(p);
      if (now - s.mtimeMs > config.FILE_TTL_MINUTES * 60_000) {
        await rm(p, { recursive: true, force: true });
        removed++;
      }
    } catch {
      /* ignore races */
    }
  }
  return removed;
}
