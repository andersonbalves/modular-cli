import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { gifFileName, readGifSize } from "../../domain/documentation/gifs/gif-size";
import { describeKeys } from "../../domain/documentation/gifs/gif-scenarios";
import { source } from "../../lib/source";
import { ComponentCatalogView, type CatalogItem } from "./component-catalog-view";

const groups = {
  Layout: ["Stack", "Row", "Panel", "Divider", "KeyHintBar", "Collapsible", "ScrollView"],
  Entrada: ["SelectList", "MultiSelectList", "TextInput", "PromptInput"],
  Dados: [
    "Text",
    "Badge",
    "StatusAlert",
    "Spinner",
    "DataTable",
    "TreeView",
    "ProgressBar",
    "TaskList",
    "Markdown",
    "DiffView",
  ],
} as const;

export async function ComponentCatalog() {
  const items: CatalogItem[] = [];
  for (const [group, names] of Object.entries(groups)) {
    for (const name of names) {
      const file = gifFileName(name);
      const slug = file.slice(0, -4);
      const page = source.getPage(["addons", "componentes", slug]);
      if (!page) throw new Error(`Guia ausente para ${name}`);
      const size = readGifSize(
        await readFile(join(process.cwd(), "public/generated/media/components", file)),
      );
      if (size.isErr()) throw new Error(`GIF inválido para ${name}: ${size.error}`);
      items.push({
        name,
        group,
        description: page.data.description ?? "",
        href: page.url,
        src: `${process.env.DOCS_BASE_PATH ?? ""}/generated/media/components/${file}`,
        keys: describeKeys(name),
        ...size.value,
      });
    }
  }
  return <ComponentCatalogView items={items} />;
}
