export const CACHE_STATES = ["cold", "warm", "corrupt", "stale"] as const;
export type CacheState = (typeof CACHE_STATES)[number];

interface CacheFile {
  readonly entries: Readonly<Record<string, { readonly key: { readonly version: string } }>>;
}

const staleOne = (warm: string): string => {
  const cache = JSON.parse(warm) as CacheFile;
  const name = Object.keys(cache.entries).sort()[0]!;
  const entry = cache.entries[name]!;
  return JSON.stringify({
    ...cache,
    entries: { ...cache.entries, [name]: { ...entry, key: { ...entry.key, version: "0.0.0" } } },
  });
};

/**
 * Content `manifest-cache.json` must have before a sample, derived from a warm cache; `undefined`
 * means the file must not exist (REQ-PERF-01).
 */
export const applyCacheState = (state: CacheState, warm: string): string | undefined => {
  switch (state) {
    case "cold":
      return undefined;
    case "warm":
      return warm;
    case "corrupt":
      return warm.slice(0, Math.floor(warm.length / 2));
    case "stale":
      return staleOne(warm);
  }
};
