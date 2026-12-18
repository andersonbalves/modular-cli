import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import routes from "./legacy-api-routes.json" with { type: "json" };

/** Preserve published TypeDoc URLs in static exports and in the development preview. */
export async function writeLegacyApi(output: string, basePath: string): Promise<void> {
  await Promise.all(
    Object.entries(routes).map(async ([from, to]) => {
      const file = join(output, from);
      const target = `${basePath}/docs/referencia/api/${to}/`;
      await mkdir(dirname(file), { recursive: true });
      await writeFile(
        file,
        `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Referência do modular-cli</title><meta http-equiv="refresh" content="0; url=${target}"><p><a href="${target}">Abrir a referência do modular-cli</a></p></html>\n`,
      );
    }),
  );
}
