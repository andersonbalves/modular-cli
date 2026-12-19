import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { normalizeApi } from "../../../domain/documentation/reference/api-model.ts";
import { checkNamesMatch } from "../../../domain/documentation/gifs/media-check.ts";
import {
  BLOCK_PAGE_NAMES,
  CATEGORY_PAGE_NAMES,
  kebabName,
  PORT_PAGE_NAMES,
  portsOf,
} from "../../../domain/documentation/reference/sdk-vocabulary.ts";

export type SdkVocabulary = Readonly<{
  blockKinds: readonly string[];
  categories: readonly string[];
}>;

const strings = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === "string");

/** `BLOCK_KINDS` and `ERROR_CATEGORIES` of the built SDK, imported by file URL (REQ-SDKG-06). */
export async function readSdkVocabulary(entry: string): Promise<SdkVocabulary> {
  let sdk: Record<string, unknown>;
  try {
    sdk = await import(pathToFileURL(entry).href);
  } catch (cause) {
    throw new Error(
      `sdk guides: não foi possível importar ${entry}; execute task docs:build de novo`,
      { cause },
    );
  }
  const { BLOCK_KINDS, ERROR_CATEGORIES } = sdk;
  if (!strings(BLOCK_KINDS) || !strings(ERROR_CATEGORIES))
    throw new Error(`sdk guides: ${entry} não exporta BLOCK_KINDS e ERROR_CATEGORIES`);
  return { blockKinds: BLOCK_KINDS, categories: ERROR_CATEGORIES };
}

const listing = (dir: string) => readdir(dir).catch(() => [] as string[]);

/**
 * Every port, block kind and error category of the SDK has one page and no page is orphan; the
 * message names the kind, category or port, or the page, and its folder (REQ-SDKG-01, REQ-SDKG-06).
 */
export async function checkSdkPages(snapshot: string): Promise<void> {
  const vocabulary = await readSdkVocabulary(join(snapshot, "app/api/packages/sdk/dist/index.js"));
  const reference = join(snapshot, "app/docs/generated/sdk.json");
  const api = normalizeApi("sdk", JSON.parse(await readFile(reference, "utf8")));
  const exported = (name: string) => api.exports.find((entry) => entry.name === name);
  const addonContext = exported("AddonContext");
  if (!addonContext) throw new Error("sdk guides: AddonContext não está na referência do SDK");
  const content = join(snapshot, "app/docs/content/docs/addons");
  const checks = [
    [portsOf(addonContext, exported("HeadlessContext")), "sdk/portas", PORT_PAGE_NAMES],
    [vocabulary.blockKinds.map(kebabName), "respostas/blocos", BLOCK_PAGE_NAMES],
    [vocabulary.categories.map(kebabName), "respostas/erros", CATEGORY_PAGE_NAMES],
  ] as const;
  for (const [names, folder, rule] of checks) {
    const found = checkNamesMatch(names, await listing(join(content, folder)), rule);
    if (found.isErr()) throw new Error(`sdk guides: ${found.error}`);
  }
}
