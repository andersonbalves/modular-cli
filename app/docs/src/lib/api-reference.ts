import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { cache } from "react";

import { apiPackages, normalizeApi } from "../domain/documentation/reference/api-model";

export const apiIndex = cache(async () =>
  Promise.all(
    apiPackages.map(async (name) => {
      const file = join(process.cwd(), "generated", `${name}.json`);
      try {
        return normalizeApi(name, JSON.parse(await readFile(file, "utf8")));
      } catch (cause) {
        throw new Error(`Referência pública inválida em ${file}`, { cause });
      }
    }),
  ),
);
