import { cliError, type CliError } from "@modular-cli/sdk";

type Factory = (message: string, hint: string) => CliError;

const DEMOS: Readonly<Record<string, { code: Uppercase<string>; make: Factory; text: string }>> = {
  validation: {
    code: "DEMO_VALIDATION",
    text: "Um valor informado não é válido.",
    make: (m, hint) => cliError.validation("DEMO_VALIDATION", m, { hint }),
  },
  "not-found": {
    code: "DEMO_NOT_FOUND",
    text: "O recurso pedido não existe.",
    make: (m, hint) => cliError.notFound("DEMO_NOT_FOUND", m, { hint }),
  },
  conflict: {
    code: "DEMO_CONFLICT",
    text: "O recurso já existe em outro estado.",
    make: (m, hint) => cliError.conflict("DEMO_CONFLICT", m, { hint }),
  },
  network: {
    code: "DEMO_NETWORK",
    text: "Não foi possível alcançar o servidor.",
    make: (m, hint) => cliError.network("DEMO_NETWORK", m, { hint }),
  },
  auth: {
    code: "DEMO_AUTH",
    text: "É preciso entrar para continuar.",
    make: (m, hint) => cliError.auth("DEMO_AUTH", m, { hint }),
  },
  internal: {
    code: "DEMO_INTERNAL",
    text: "Algo inesperado aconteceu.",
    make: (m, hint) => cliError.internal("DEMO_INTERNAL", m, { hint }),
  },
};

export const ERROR_DEMO_CATEGORIES: readonly string[] = Object.keys(DEMOS);

/** A fixed demonstration failure for one category, or `undefined` when the category is unknown. */
export const errorDemo = (category: unknown): CliError | undefined => {
  const demo = typeof category === "string" ? DEMOS[category] : undefined;
  return demo
    ? demo.make(`Demonstração: ${demo.text}`, "Isto é só uma demonstração; nada foi alterado.")
    : undefined;
};
