import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { CaptureWorkspace } from "../capture/prepare.ts";

const decisions = [
  "0001-errors-as-values.md",
  "0002-two-stage-lazy-loading.md",
  "0003-bundled-node-runtime.md",
  "0004-cli-home-layout-and-self-update.md",
  "0005-host-owned-telemetry-pipeline.md",
  "0006-w3c-trace-context-propagation.md",
  "0007-quality-toolchain.md",
  "0008-pkce-loopback-auth-with-pluggable-browser.md",
  "0009-embedded-addon-policy-behind-policy-source.md",
  "0010-two-acceptance-executors.md",
  "0011-flow-directories-and-lazy-composition.md",
  "0012-test-evidence-and-incremental-enforcement.md",
  "0018-static-documentation-site.md",
  "0019-reproducible-terminal-capture.md",
] as const;
// Keep the published routes for decisions renumbered during the rebase.
const publishedDecisionSlugs: Readonly<Record<string, string>> = {
  "0018-static-documentation-site.md": "0013-static-documentation-site",
  "0019-reproducible-terminal-capture.md": "0014-reproducible-terminal-capture",
};

function decisionSlug(filename: string): string {
  return publishedDecisionSlugs[filename] ?? filename.replace(/\.md$/, "");
}

const diagrams = [
  {
    id: "boot",
    title: "Fluxo de inicialização do Host",
    path: "app/core/packages/engine/src/application/boot/flow.mmd",
  },
  {
    id: "instalacao-addon",
    title: "Fluxo de instalação de Addon",
    path: "app/core/packages/engine/src/application/addons/flows/install/flow.mmd",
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
  for (const filename of decisions) {
    const text = await source(root, `docs/adr/${filename}`);
    if (!/status(?:\*\*)?\s*(?::|—)\s*accepted/i.test(text))
      throw new Error(`reviewed content: ADR ${filename} is not accepted`);
    const title = text.match(/^#\s+(.+)$/m)?.[1];
    if (!title) throw new Error(`reviewed content: ADR ${filename} has no title`);
    const body = text.replace(/^#\s+.+\r?\n/, "");
    await writeFile(
      join(adrDir, `${decisionSlug(filename)}.md`),
      `---\ntitle: ${JSON.stringify(title)}\n---\n\nDocumento original do repositório, em inglês.\n\n${body}`,
    );
  }
  await writeFile(
    join(output, "meta.json"),
    JSON.stringify({
      title: "Documentos do repositório",
      pages: ["glossario", ...diagrams.map((item) => item.id), "decisoes"],
    }) + "\n",
  );
  await writeFile(
    join(adrDir, "meta.json"),
    JSON.stringify({
      title: "Decisões (ADRs)",
      pages: decisions.map(decisionSlug),
    }) + "\n",
  );
  const glossary = await source(root, "GLOSSARY.md");
  await writeFile(
    join(output, "glossario.md"),
    `---\ntitle: Glossário\n---\n\nVocabulário canônico do projeto, no idioma original.\n\n${glossary.replace(/^#\s+.+\r?\n/, "")}`,
  );
  for (const item of diagrams) {
    const text = await source(root, item.path);
    if (!text.trim() || text.includes("```"))
      throw new Error(`reviewed content: invalid diagram ${item.path}`);
    await writeFile(
      join(output, `${item.id}.mdx`),
      `---\ntitle: ${JSON.stringify(item.title)}\n---\n\nDiagrama mantido no repositório: \`${item.path}\`.\n\n\`\`\`mermaid\n${text.trim()}\n\`\`\`\n`,
    );
  }
}
