import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { selectAcceptedDecisions } from "../../../domain/documentation/reference/decisions.ts";
import type { CaptureWorkspace } from "../capture/prepare.ts";

// Keep the published routes for decisions renumbered during the rebase.
const publishedDecisionSlugs: Readonly<Record<string, string>> = {
  "0018-static-documentation-site.md": "0013-static-documentation-site",
  "0019-reproducible-terminal-capture.md": "0014-reproducible-terminal-capture",
};

/** Repository diagrams the site names; a missing source fails the build with its path (REQ-DOC-07). */
export const reviewedDiagrams = [
  {
    id: "pacotes",
    title: "Pacotes e fronteiras",
    path: "docs/CLI_STRUCTURE.mmd",
  },
  {
    id: "boot",
    title: "Fluxo de inicialização do Host",
    path: "app/core/packages/engine/src/application/boot/boot.flow.mmd",
  },
  {
    id: "execucao-comando",
    title: "Fluxo de execução de um comando",
    path: "app/core/packages/engine/src/application/run-command/run-command.flow.mmd",
  },
  {
    id: "instalacao-addon",
    title: "Fluxo de instalação de Addon",
    path: "app/core/packages/engine/src/application/addons/flows/install/install.flow.mmd",
  },
  {
    id: "atualizacao-cli",
    title: "Fluxo de autoatualização da CLI",
    path: "app/core/packages/engine/src/application/self/flows/update/self-update.flow.mmd",
  },
  {
    id: "modo-watch",
    title: "Fluxo do modo --watch",
    path: "app/core/packages/cli/src/application/watch/watch.flow.mmd",
  },
  {
    id: "captura-exemplos",
    title: "Fluxo de captura dos exemplos de terminal",
    path: "app/docs/src/application/documentation/flows/capture-examples/flow.mmd",
  },
] as const;

async function source(root: string, path: string): Promise<string> {
  try {
    return await readFile(join(root, path), "utf8");
  } catch {
    throw new Error(`reviewed content: missing source ${path}`);
  }
}

/** Import only the reviewed, explicitly selected repository documents into the isolated build. */
export async function generateReviewedContent(workspace: CaptureWorkspace): Promise<void> {
  const root = workspace.snapshot;
  const output = join(root, "app/docs/content/docs/arquitetura/gerado");
  const adrDir = join(output, "decisoes");
  await mkdir(adrDir, { recursive: true });
  const names = (await readdir(join(root, "docs/adr"))).filter((name) => name.endsWith(".md"));
  const files = await Promise.all(
    names.map(async (name) => ({ name, text: await source(root, `docs/adr/${name}`) })),
  );
  const selected = selectAcceptedDecisions(files, publishedDecisionSlugs);
  if (selected.isErr())
    throw new Error(`reviewed content: ADR ${selected.error.file}: ${selected.error.reason}`);
  const decisions = selected.value;
  for (const decision of decisions) {
    await writeFile(
      join(adrDir, `${decision.slug}.md`),
      `---\ntitle: ${JSON.stringify(decision.title)}\n---\n\nDocumento original do repositório, em inglês.\n\n${decision.body}`,
    );
  }
  await writeFile(
    join(output, "meta.json"),
    JSON.stringify({
      title: "Documentos do repositório",
      pages: ["index", "glossario", ...reviewedDiagrams.map((item) => item.id), "decisoes"],
    }) + "\n",
  );
  await writeFile(
    join(adrDir, "index.md"),
    `---\ntitle: Decisões (ADRs)\ndescription: As decisões arquiteturais aceitas, no idioma original.\n---\n\n${decisions
      .map((decision) => `- [${decision.title}](./${decision.slug}/)`)
      .join("\n")}\n`,
  );
  await writeFile(
    join(output, "index.mdx"),
    `---\ntitle: Documentos do repositório\ndescription: Glossário, diagramas e decisões mantidos no repositório.\n---\n\nO conteúdo desta seção vem do repositório, no idioma original, e é importado a cada build.\n\n- [Glossário](glossario/)\n- [Decisões (ADRs)](decisoes/)\n${reviewedDiagrams
      .map((item) => `- [${item.title}](${item.id}/)`)
      .join("\n")}\n`,
  );
  await writeFile(
    join(adrDir, "meta.json"),
    JSON.stringify({
      title: "Decisões (ADRs)",
      pages: ["index", ...decisions.map((decision) => decision.slug)],
    }) + "\n",
  );
  const glossary = await source(root, "GLOSSARY.md");
  await writeFile(
    join(output, "glossario.md"),
    `---\ntitle: Glossário\n---\n\nVocabulário canônico do projeto, no idioma original.\n\n${glossary.replace(/^#\s+.+\r?\n/, "")}`,
  );
  for (const item of reviewedDiagrams) {
    const text = await source(root, item.path);
    if (!text.trim() || text.includes("```"))
      throw new Error(`reviewed content: invalid diagram ${item.path}`);
    await writeFile(
      join(output, `${item.id}.mdx`),
      `---\ntitle: ${JSON.stringify(item.title)}\n---\n\nDiagrama mantido no repositório: \`${item.path}\`.\n\n\`\`\`mermaid\n${text.trim()}\n\`\`\`\n`,
    );
  }
}
