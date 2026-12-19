import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { cache } from "react";
import { parseCatalogComponents } from "../domain/documentation/gifs/gif-scenarios";

/** The Showcase catalog's components, from the captured `showcase catalog --json`. */
export const catalogComponents = cache(async () => {
  const file = join(process.cwd(), "generated", "showcase-catalog-json.ansi");
  const parsed = parseCatalogComponents(await readFile(file, "utf8"));
  if (parsed.isErr())
    throw new Error(`Catálogo da Showcase inválido em ${file}: ${parsed.error.reason}`);
  return parsed.value;
});
