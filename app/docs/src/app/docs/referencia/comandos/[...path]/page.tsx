import { notFound } from "next/navigation";
import Link from "next/link";
import { DocsBody, DocsDescription, DocsPage, DocsTitle } from "fumadocs-ui/layouts/docs/page";
import { commandPages } from "../../../../../components/reference/command-index";

export async function generateStaticParams() {
  return (await commandPages()).map((page) => ({ path: page.route.split("/") }));
}

export default async function CommandPage({ params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const command = (await commandPages()).find((page) => page.route === path.join("/"));
  if (!command) notFound();
  return (
    <DocsPage toc={[]}>
      <DocsTitle>{command.title}</DocsTitle>
      <DocsDescription>{command.summary}</DocsDescription>
      <DocsBody>
        <p>
          <Link href="/docs/referencia">← Referência</Link>
        </p>
        {command.description && <p>{command.description}</p>}
        <p>Addon: {command.addon}</p>
        <h2>Sintaxe</h2>
        <pre>
          {[
            "modular-cli",
            ...path,
            ...command.args.map((arg) => {
              const label = arg.name + (arg.variadic ? "..." : "");
              return arg.required ? `<${label}>` : `[${label}]`;
            }),
            command.options.length ? "[opções]" : "",
          ]
            .filter(Boolean)
            .join(" ")}
        </pre>
        <h2>Argumentos</h2>
        {command.args.length ? (
          <ul>
            {command.args.map((arg) => (
              <li key={arg.name}>
                <code>{arg.required ? `<${arg.name}>` : `[${arg.name}]`}</code> {arg.description}
              </li>
            ))}
          </ul>
        ) : (
          <p>Sem argumentos.</p>
        )}
        <h2>Opções</h2>
        {command.options.length ? (
          <ul>
            {command.options.map((option) => (
              <li key={option.name}>
                <code>
                  {option.short ? `-${option.short}, ` : ""}--{option.name}
                  {option.type === "boolean" ? "" : ` <${option.type}>`}
                </code>{" "}
                {option.description}
              </li>
            ))}
          </ul>
        ) : (
          <p>Sem opções específicas.</p>
        )}
        {command.examples.length > 0 && (
          <>
            <h2>Exemplos</h2>
            {command.examples.map((example) => (
              <pre key={example}>{example}</pre>
            ))}
          </>
        )}
      </DocsBody>
    </DocsPage>
  );
}
