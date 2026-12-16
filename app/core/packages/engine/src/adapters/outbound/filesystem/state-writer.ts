import { encodeCache, type ManifestCache } from "../../../domain/discovery/cache-entry.js";
import { encodeState, type AddonStateEntry } from "../../../domain/home/decode-state.js";
import { writeFileAtomic } from "./atomic-write.js";

/** Atomically writes `state/addons.json` (REQ-INST-08). */
export const writeAddonState = async (
  path: string,
  entries: Readonly<Record<string, AddonStateEntry>>,
): Promise<void> => {
  await writeFileAtomic(path, encodeState(entries), { mode: 0o644 });
};

/** Atomically writes `addons/manifest-cache.json` (REQ-INST-08). */
export const writeManifestCache = async (path: string, cache: ManifestCache): Promise<void> => {
  await writeFileAtomic(path, encodeCache(cache), { mode: 0o644 });
};
