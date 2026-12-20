import { readFile } from "node:fs/promises";
import { join } from "node:path";
import Link from "next/link";
import {
  groupCommandPages,
  type CommandPage,
} from "../../domain/documentation/reference/map-reference";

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
  return (
    <>
      <h2>Contratos públicos</h2>
      <ul>
        <li>
          <Link href="/docs/referencia/api/sdk">SDK</Link>
        </li>
        <li>
          <Link href="/docs/referencia/api/sdk-testing">Helpers de teste do SDK</Link>
        </li>
        <li>
          <Link href="/docs/referencia/api/tui-components">Componentes TUI</Link>
        </li>
      </ul>
      <h2>Comandos</h2>
      {groupCommandPages(pages).map(([family, commands]) => (
        <section key={family}>
          <h3>
            <code>{family}</code>
          </h3>
          <ul>
            {commands?.map((page) => (
              <li key={page.route}>
                <Link href={`/docs/referencia/comandos/${page.route}`}>{page.title}</Link> —{" "}
                {page.summary}
              </li>
            ))}
          </ul>
        </section>
      ))}
      <h2>Opções globais</h2>
      <p>A ajuda abaixo é gerada pela CLI compilada.</p>
      <pre>{help}</pre>
    </>
  );
}
