import { commentText } from "../../../domain/documentation/reference/api-model";
import { apiIndex } from "../../../lib/api-reference";
import { createSearchAPI } from "fumadocs-core/search/server";
import { commandPages } from "../../../components/reference/command-index";
import { source } from "../../../lib/source";
import { audienceTags } from "../../../lib/search-audience";

export const revalidate = false;

export const { staticGET: GET } = createSearchAPI("advanced", {
  indexes: async () => {
    const content = await Promise.all(
      source.getPages().map(async (page) => ({
        id: page.url,
        url: page.url,
        title: page.data.title,
        description: page.data.description,
        tag: audienceTags(page.url),
        structuredData: await page.data.structuredData(),
      })),
    );
    const commands = (await commandPages()).map((command) => ({
      id: `/docs/referencia/comandos/${command.route}`,
      url: `/docs/referencia/comandos/${command.route}`,
      title: command.title,
      description: command.summary,
      tag: ["cli", "addons", "core"],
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
    const api = (await apiIndex()).flatMap((pkg) =>
      pkg.exports.map((symbol) => ({
        id: symbol.url,
        url: symbol.url,
        title: symbol.name,
        description: commentText(symbol.comment?.summary),
        tag: ["addons", "core"],
        structuredData: {
          headings: [],
          contents: (symbol.children ?? []).map((member) => ({
            heading: undefined,
            content: member.name,
          })),
        },
      })),
    );
    return [...content, ...commands, ...api];
  },
});
