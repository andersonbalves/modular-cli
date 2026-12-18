import Link from "next/link";
import type { CSSProperties } from "react";
import { SurfaceCurve } from "../graphics/surface-curve";

const modules = {
  core: [
    ["/docs/documentacao/instalacao", "Instalação"],
    ["#exemplos-do-hello", "Exemplos"],
    ["/docs/documentacao/configuracao", "Configuração"],
    ["/docs/referencia", "Referência"],
  ],
  skills: [
    ["#instalação", "Instalação"],
    ["#exemplo", "Exemplo"],
    ["#configuração", "Configuração"],
    ["#referência", "Referência"],
  ],
  devin: [
    ["#instalação", "Instalação"],
    ["#exemplo", "Exemplo"],
    ["#configuração", "Configuração"],
    ["#referência", "Referência"],
  ],
} as const;

export function ModuleNavigation({ module }: { module: keyof typeof modules }) {
  return (
    <nav
      aria-label="Nesta página e nos guias relacionados"
      className="docs-module-navigation not-prose"
      data-module={module}
      style={{ "--docs-accent": `var(--docs-${module})` } as CSSProperties}
    >
      <SurfaceCurve />
      <ul className="flex flex-wrap gap-x-5 gap-y-2">
        {modules[module].map(([href, label]) => (
          <li key={href}>
            <Link href={href} className="font-medium underline underline-offset-4">
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
