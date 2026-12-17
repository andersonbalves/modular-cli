import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { createSearchAPI } from "fumadocs-core/search/server";
import { commandPages } from "../../../components/reference/command-index";
import { source } from "../../../lib/source";

export const revalidate = false;

export const { staticGET: GET } = createSearchAPI("advanced", {
  indexes: async () => {
    const content = await Promise.all(
      source.getPages().map(async (page) => ({
        id: page.url,
        url: page.url,
        title: page.data.title,
        description: page.data.description,
        structuredData: await page.data.structuredData(),
      })),
    );
    const commands = (await commandPages()).map((command) => ({
      id: `/docs/referencia/comandos/${command.route}`,
      url: `/docs/referencia/comandos/${command.route}`,
      title: command.title,
      description: command.summary,
      structuredData: {
        headings: [],
        contents: [
          {
            heading: undefined,
            content: [
              command.summary,
              ...command.args.map((arg) => arg.name),
              ...command.options.map((option) => `--${option.name}`),
            ].join(" "),
          },
        ],
      },
    }));
    const api = await Promise.all(
      ["sdk", "sdk-testing", "tui-components"].map(async (name) => {
        const data: unknown = JSON.parse(
          await readFile(join(process.cwd(), "generated", `${name}.json`), "utf8"),
        );
        if (
          !data ||
          typeof data !== "object" ||
          !("children" in data) ||
          !Array.isArray(data.children)
        )
          throw new Error(`Referência pública inválida: ${name}`);
        const names = data.children.flatMap((entry: unknown) =>
          entry && typeof entry === "object" && "name" in entry && typeof entry.name === "string"
            ? [entry.name]
            : [],
        );
        if (names.length === 0) throw new Error(`Referência pública vazia: ${name}`);
        return {
          id: `/generated/reference/${name}/index.html`,
          url: `/generated/reference/${name}/index.html`,
          title: name,
          structuredData: {
            headings: [],
            contents: names.map((symbol: string) => ({ heading: undefined, content: symbol })),
          },
        };
      }),
    );
    return [...content, ...commands, ...api];
  },
});
