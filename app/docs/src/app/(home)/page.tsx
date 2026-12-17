import Link from "next/link";
import { sections } from "../../lib/navigation";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-10 px-6 py-16">
      <section className="flex flex-col gap-4">
        <h1 className="text-4xl font-bold tracking-tight md:text-5xl">modular-cli</h1>
        <p className="max-w-2xl text-lg text-fd-muted-foreground">
          Uma CLI extensível por Addons: comandos headless para automação, telas Ink para uso
          interativo e uma política de confiança embutida na release.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link
            href="/docs/documentacao/instalacao"
            className="rounded-lg bg-fd-primary px-4 py-2 text-sm font-medium text-fd-primary-foreground"
          >
            Começar
          </Link>
          <Link
            href="/docs/addons/primeiro-addon"
            className="rounded-lg border border-fd-border px-4 py-2 text-sm font-medium hover:bg-fd-accent"
          >
            Criar um Addon
          </Link>
        </div>
      </section>
      <section className="grid gap-4 sm:grid-cols-2">
        {sections.map((section) => (
          <Link
            key={section.href}
            href={section.href}
            className="rounded-xl border border-fd-border bg-fd-card p-6 transition-colors hover:bg-fd-accent"
          >
            <h2 className="text-lg font-semibold">{section.title}</h2>
            <p className="mt-1 text-sm text-fd-muted-foreground">{section.description}</p>
          </Link>
        ))}
      </section>
    </main>
  );
}
