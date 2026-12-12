import { decodeCache, encodeCache } from "../../domain/discovery/cache-entry.js";
import type { CliHomePort } from "../../ports.js";

/**
 * Removes one package's entry from `manifest-cache.json` so the next boot rebuilds it (REQ-DISC-06).
 * Best effort: failing to invalidate only means the same error shows once more.
 */
export const invalidateCacheEntry = async (
  home: CliHomePort,
  packageName: string,
): Promise<void> => {
  const text = await home.readText(home.paths.manifestCache);
  if (text.isErr()) return;
  const read = decodeCache(text.value);
  if (read.kind !== "ok" || !(packageName in read.cache.entries)) return;
  const { [packageName]: _removed, ...entries } = read.cache.entries;
  await home.writeAtomic(home.paths.manifestCache, encodeCache({ ...read.cache, entries }));
};
