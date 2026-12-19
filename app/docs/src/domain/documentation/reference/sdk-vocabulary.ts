import type { Reflection } from "./api-model";
import type { NamedFiles } from "../gifs/media-check";

/** `keyValue` → `key-value`, `NOT_FOUND` → `not-found`: the page name of a block kind or category. */
export const kebabName = (name: string): string =>
  name
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/_/g, "-")
    .toLowerCase();

const portsIn = (context: Reflection | undefined): string[] =>
  (context?.children ?? [])
    .filter((member) => member.type?.type === "reference" && member.type.name?.endsWith("Port"))
    .map((member) => member.name);

/** The ports a command receives: those of `AddonContext` and `HeadlessContext`, sorted (REQ-SDKG-01). */
export const portsOf = (
  addonContext: Reflection,
  headlessContext: Reflection | undefined,
): string[] => [...new Set([...portsIn(addonContext), ...portsIn(headlessContext)])].sort();

const pages = (what: string, folder: string, fix: string): NamedFiles => ({
  extension: ".mdx",
  ignore: ["index.mdx", "meta.json"],
  what,
  where: `app/docs/content/docs/addons/${folder}`,
  fix,
});

export const PORT_PAGE_NAMES = pages(
  "guias de porta",
  "sdk/portas",
  "escreva ou remova o guia da porta",
);
export const BLOCK_PAGE_NAMES = pages(
  "páginas de bloco",
  "respostas/blocos",
  "escreva ou remova a página do bloco",
);
export const CATEGORY_PAGE_NAMES = pages(
  "páginas de categoria",
  "respostas/erros",
  "escreva ou remova a página da categoria",
);
