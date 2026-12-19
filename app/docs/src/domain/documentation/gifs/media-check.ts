import { err, ok, type Result } from "neverthrow";
import { gifFileName } from "./gif-size.ts";

/** What one kind of per-component file is called and where it lives, for the messages. */
export type NamedFiles = Readonly<{
  extension: string;
  /** Files of that extension that are not per-component, such as `index.mdx`. */
  ignore: readonly string[];
  what: string;
  where: string;
  fix: string;
}>;

export const GIF_NAMES: NamedFiles = {
  extension: ".gif",
  ignore: [],
  what: "GIFs",
  where: "docs/media/components",
  fix: "regenere com task docs:gifs",
};

/** Demos of example addons, kept apart from the catalog components (REQ-GIF-07). */
export const ADDON_GIF_NAMES: NamedFiles = {
  extension: ".gif",
  ignore: [],
  what: "GIFs de addons",
  where: "docs/media/addons",
  fix: "regenere com task docs:gifs",
};

/** The example addons that have a demo; each is `docs/media/addons/<name>.gif`. */
export const ADDON_DEMOS: readonly string[] = ["devin"];

export const GUIDE_NAMES: NamedFiles = {
  extension: ".mdx",
  ignore: ["index.mdx"],
  what: "guias",
  where: "app/docs/content/docs/addons/componentes",
  fix: "escreva ou remova a página do guia",
};

/**
 * Every catalog component has one file named after it in kebab case, and every file has a
 * component (REQ-GIF-05, REQ-GUIDE-01). Only names are compared, never content.
 */
export function checkNamesMatch(
  components: readonly string[],
  files: readonly string[],
  names: NamedFiles,
): Result<void, string> {
  const wanted = new Set(
    components.map((component) => gifFileName(component).replace(/\.gif$/, names.extension)),
  );
  const present = new Set(
    files.filter((name) => name.endsWith(names.extension) && !names.ignore.includes(name)),
  );
  const missing = [...wanted].filter((name) => !present.has(name)).sort();
  const orphan = [...present].filter((name) => !wanted.has(name)).sort();
  if (missing.length === 0 && orphan.length === 0) return ok(undefined);
  const lines = [
    ...(missing.length ? [`faltam ${names.what} em ${names.where}: ${missing.join(", ")}`] : []),
    ...(orphan.length ? [`${names.what} sem componente no catálogo: ${orphan.join(", ")}`] : []),
    names.fix,
  ];
  return err(lines.join("; "));
}
