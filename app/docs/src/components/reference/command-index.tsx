import { readFile } from "node:fs/promises";
import { join } from "node:path";
import Link from "next/link";
import type { CommandPage } from "../../domain/documentation/reference/map-reference";

async function file(name: string): Promise<string> {
  try {
    return await readFile(join(process.cwd(), "generated", name), "utf8");
  } catch {
    throw new Error(`Referência gerada ausente: ${name}. Execute task docs:build.`);
  }
}

export async function commandPages(): Promise<CommandPage[]> {
  const value: unknown = JSON.parse(await file("commands.json"));
  if (!Array.isArray(value) || value.length === 0)
    throw new Error("Referência de comandos vazia ou inválida.");
  return value as CommandPage[];
}

export async function CommandIndex() {
  const pages = await commandPages();
  const help = await file("cli-help.txt");
  const base = process.env.DOCS_BASE_PATH ?? "";
  return (
    <>
      <h2>Comandos</h2>
      <ul>
        {pages.map((page) => (
          <li key={page.route}>
            <Link href={`/docs/referencia/comandos/${page.route}`}>{page.title}</Link> —{" "}
            {page.summary}
          </li>
        ))}
      </ul>
      <h2>Opções globais</h2>
      <p>A ajuda abaixo é gerada pela CLI compilada.</p>
      <pre>{help}</pre>
      <h2>Contratos públicos</h2>
      <ul>
        <li>
          <a href={`${base}/generated/reference/sdk/index.html`}>SDK</a>
        </li>
        <li>
          <a href={`${base}/generated/reference/sdk-testing/index.html`}>Helpers de teste do SDK</a>
        </li>
        <li>
          <a href={`${base}/generated/reference/tui-components/index.html`}>Componentes TUI</a>
        </li>
      </ul>
    </>
  );
}
