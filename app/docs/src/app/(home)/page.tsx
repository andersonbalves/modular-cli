import Link from "next/link";
import { SurfaceCurve } from "../../components/graphics/surface-curve";
import { Terminal } from "../../components/terminal/terminal";
import { CopyCommand } from "../../components/terminal/terminal-controls";
import { sections } from "../../lib/navigation";

const installCommand = "npm install -g @modular-cli/cli";

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-12 md:py-20">
      <section className="docs-hero px-2 py-8">
        <SurfaceCurve />
        <div className="space-y-5">
          <h1 className="text-4xl font-bold tracking-tight md:text-6xl">
            Uma CLI que cresce com seus Addons
          </h1>
          <p className="text-lg text-fd-muted-foreground">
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
              href="/docs/documentacao"
              className="rounded-lg bg-[var(--docs-accent)] px-4 py-2 text-fd-background"
            >
              Usar a CLI
            </Link>
            <Link href="/docs/addons/primeiro-addon" className="underline underline-offset-4">
              Criar um Addon
            </Link>
          </div>
        </div>
        <div className="min-w-0">
          <Terminal id="hello-say" />
          <Link href="/docs/documentacao#exemplos-do-hello" className="text-sm underline">
            Ver também a sessão interativa
          </Link>
        </div>
      </section>
      <section className="mt-14 border-t border-fd-border pt-8">
        <h2 className="mb-5 text-2xl font-semibold">Explore o modular-cli</h2>
        <ul className="grid gap-x-10 gap-y-4 sm:grid-cols-2">
          {sections.map((section) => (
            <li key={section.href}>
              <Link href={section.href} className="font-medium underline-offset-4 hover:underline">
                {section.title}
              </Link>
              <p className="text-sm text-fd-muted-foreground">{section.description}</p>
            </li>
          ))}
        </ul>
      </section>
      <section className="mt-14">
        <h2 className="mb-4 text-2xl font-semibold">Como os módulos se conectam</h2>
        <p className="max-w-prose text-fd-muted-foreground">
          O Core hospeda os Addons. Skills e Devin usam o mesmo SDK público para declarar comandos.
        </p>
        <div className="docs-ecosystem mt-5">
          <svg
            viewBox="0 0 900 190"
            preserveAspectRatio="none"
            aria-hidden="true"
            focusable="false"
          >
            <path
              fill="var(--docs-skills)"
              d="M0 75C10 0 440-5 525 55s-18 132-130 130S0 191 0 75Z"
            />
            <path
              fill="var(--docs-devin)"
              d="M900 115c-10 75-440 80-525 20S393 3 505 5s395-6 395 110Z"
            />
          </svg>
          <Link href="/docs/addons/skills">Addon Skills</Link>
          <Link href="/docs/referencia/api/sdk">SDK público</Link>
          <Link href="/docs/addons/devin">Addon Devin</Link>
        </div>
      </section>
    </main>
  );
}
