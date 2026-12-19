import Link from "next/link";
import { Blocks, BookOpen, GitBranch, TerminalSquare } from "lucide-react";
import { Terminal } from "../../components/terminal/terminal";
import { CopyCommand } from "../../components/terminal/terminal-controls";

const installCommand = "npm install -g @modular-cli/cli";
const basePath = process.env.DOCS_BASE_PATH ?? "";

const journeys = [
  {
    title: "Usar a CLI",
    icon: TerminalSquare,
    description: "Instale a CLI, configure seu ambiente e automatize tarefas no terminal.",
    links: [
      ["Instalação", "/docs/documentacao/instalacao"],
      ["Comandos", "/docs/referencia"],
      ["Configuração", "/docs/documentacao/configuracao"],
    ],
  },
  {
    title: "Desenvolver Addons",
    icon: Blocks,
    description: "Crie comandos e interfaces interativas com o SDK público.",
    links: [
      ["Primeiro Addon", "/docs/addons/primeiro-addon"],
      ["Componentes TUI", "/docs/addons/componentes"],
      ["SDK", "/docs/addons/sdk"],
    ],
  },
  {
    title: "Desenvolver a CLI",
    icon: GitBranch,
    description: "Conheça a arquitetura e contribua com o projeto.",
    links: [
      ["Como contribuir", "/docs/arquitetura/contribuicao"],
      ["Arquitetura", "/docs/arquitetura"],
      ["Host", "/docs/arquitetura/host"],
    ],
  },
] as const;

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-12 md:py-20">
      <section className="docs-hero py-5">
        <div className="space-y-5">
          <h1 className="text-4xl font-bold tracking-tight md:text-5xl">
            Uma CLI que cresce com seus Addons
          </h1>
          <p className="max-w-xl text-lg text-fd-muted-foreground">
            Automatize tarefas e crie comandos e interfaces interativas no terminal.
          </p>
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-fd-border bg-fd-card p-3">
            <code className="break-all text-sm">{installCommand}</code>
            <CopyCommand command={installCommand} />
          </div>
          <p className="text-sm text-fd-muted-foreground">
            Requer Node.js 18+ e acesso ao registro npm que distribui a CLI.{" "}
            <Link href="/docs/documentacao/instalacao">Ver instalação</Link>.
          </p>
          <div className="flex flex-wrap items-center gap-4 text-sm font-medium">
            <Link
              href="/docs/documentacao/instalacao"
              className="rounded-lg bg-[var(--docs-accent)] px-4 py-2 text-fd-background"
            >
              Começar agora
            </Link>
            <Link href="/docs/addons/primeiro-addon" className="underline underline-offset-4">
              Criar um Addon
            </Link>
          </div>
        </div>
        <div className="min-w-0">
          <p className="text-sm text-fd-muted-foreground">Exemplo com o Addon Hello carregado</p>
          <Terminal id="hello-say" />
          <Link href="/docs/addons/primeiro-addon" className="text-sm underline underline-offset-4">
            Conhecer o exemplo Hello
          </Link>
        </div>
      </section>
      <section className="mt-16 border-t border-fd-border pt-10">
        <h2 className="mb-2 text-2xl font-semibold">Por onde começar?</h2>
        <p className="text-fd-muted-foreground">
          Escolha o caminho que corresponde ao seu trabalho.
        </p>
        <div className="mt-8 grid gap-8 md:grid-cols-3">
          {journeys.map(({ title, icon: Icon, description, links }) => (
            <div key={title} className="journey">
              <Icon aria-hidden="true" size={24} className="mb-4 text-[var(--docs-core)]" />
              <h3 className="text-lg font-semibold">{title}</h3>
              <p className="mt-2 text-fd-muted-foreground">{description}</p>
              <ul className="mt-4 space-y-2">
                {links.map(([label, href]) => (
                  <li key={href}>
                    <Link className="underline underline-offset-4" href={href}>
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
      <section className="mt-16 border-t border-fd-border pt-10">
        <BookOpen aria-hidden="true" size={24} className="mb-4 text-[var(--docs-core)]" />
        <h2 className="text-2xl font-semibold">Consulte a referência</h2>
        <p className="mt-2 max-w-prose text-fd-muted-foreground">
          Encontre comandos, contratos públicos e componentes. A documentação também oferece um
          índice de texto para agentes.
        </p>
        <div className="mt-4 flex flex-wrap gap-6">
          <Link className="underline underline-offset-4" href="/docs/referencia">
            Abrir referência
          </Link>
          <a className="underline underline-offset-4" href={`${basePath}/llms.txt`}>
            Índice para agentes
          </a>
        </div>
      </section>
    </main>
  );
}
