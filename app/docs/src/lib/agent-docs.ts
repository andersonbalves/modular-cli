import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { source } from "./source";
import { expandExamples, prefixDocLinks } from "./agent-content";

const basePath = process.env.DOCS_BASE_PATH ?? "";
const profiles = {
  cli: { title: "Usar a CLI", prefix: "/docs/documentacao" },
  addons: { title: "Desenvolver Addons", prefix: "/docs/addons" },
  core: { title: "Desenvolver a CLI", prefix: "/docs/arquitetura" },
} as const;

export type AgentProfile = keyof typeof profiles;
export const agentProfiles = Object.keys(profiles) as AgentProfile[];
type DocPage = ReturnType<typeof source.getPages>[number];

export function markdownUrl(page: DocPage) {
  return `${basePath}/llms/pages/${page.slugs.join("/")}.md`;
}

export async function agentPage(page: DocPage) {
  const path = page.absolutePath ?? join(process.cwd(), "content/docs", page.path);
  const raw = await readFile(path, "utf8");
  const body = await expandExamples(
    prefixDocLinks(raw.replace(/^---\s*\n[\s\S]*?\n---\s*\n/, ""), basePath),
    (file) => {
      const folder = file.includes("/") ? "examples" : "examples/components";
      return readFile(join(process.cwd(), folder, file), "utf8");
    },
  );
  return `# ${page.data.title}\n\nFonte: ${basePath}${page.url}\n\n${body}`;
}

/** The index and profile documents are generated from the same source as the site. */
export function agentIndex() {
  const pages = source.getPages();
  return [
    "# modular-cli",
    "",
    "> Documentação para usuários da CLI, desenvolvedores de Addons e contribuidores.",
    "",
    ...agentProfiles.flatMap((profile) => [
      `## ${profiles[profile].title}`,
      "",
      `- [Conteúdo da seção](${basePath}/llms/${profile}.txt)`,
      ...pages
        .filter((page) => page.url.startsWith(profiles[profile].prefix))
        .map(
          (page) => `- [${page.data.title}](${markdownUrl(page)}): ${page.data.description ?? ""}`,
        ),
      "",
    ]),
    "## Referência",
    "",
    `- [Comandos e contratos públicos](${basePath}/docs/referencia/)`,
    "",
    "Os arquivos contêm o MDX de origem com exemplos de código expandidos. Demonstrações e referências geradas estão disponíveis no site.",
    "",
  ].join("\n");
}

export async function agentProfile(profile: AgentProfile) {
  const pages = source.getPages().filter((page) => page.url.startsWith(profiles[profile].prefix));
  const documents = await Promise.all(pages.map(agentPage));
  return `# ${profiles[profile].title}\n\nConteúdo MDX com exemplos de código expandidos. Consulte as páginas para demonstrações e referências inseridas por componentes.\n\n${documents.join("\n\n---\n\n")}`;
}

export async function agentFull() {
  const documents = await Promise.all(source.getPages().map(agentPage));
  return `# Documentação modular-cli\n\nConteúdo MDX com exemplos de código expandidos. Consulte as páginas para demonstrações e referências inseridas por componentes.\n\n${documents.join("\n\n---\n\n")}`;
}

export function agentCatalog() {
  return source.getPages().map((page) => ({
    title: page.data.title,
    description: page.data.description ?? "",
    url: `${basePath}${page.url}`,
    markdown: markdownUrl(page),
  }));
}
