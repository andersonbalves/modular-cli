import type { CatalogCommand, CatalogV1 } from "./catalog.js";
import type { CheckStatus, Finding } from "./health.js";

const MARKS: Readonly<Record<CheckStatus, string>> = {
  ok: "✔",
  warning: "⚠",
  error: "✖",
  unavailable: "?",
};

export const renderHealth = (findings: readonly Finding[]): string =>
  findings
    .map(({ status, check, message, nextStep }) =>
      [
        `${MARKS[status]} ${check}: ${message}`,
        ...(nextStep === undefined ? [] : [`  ${nextStep}`]),
      ].join("\n"),
    )
    .join("\n");

const partialLines = (catalog: CatalogV1): readonly string[] =>
  catalog.partial
    ? [
        "",
        "Lista parcial:",
        ...catalog.diagnostics.map(
          ({ code, packageName }) =>
            `  ${code}${packageName === undefined ? "" : ` (${packageName})`}`,
        ),
      ]
    : [];

export const renderCatalog = (catalog: CatalogV1): string => {
  const width = Math.max(0, ...catalog.commands.map(({ path }) => path.join(" ").length));
  return [
    ...catalog.commands.map(
      ({ path, summary, origin }) =>
        `${path.join(" ").padEnd(width)}  ${summary} [${origin.addonId}]`,
    ),
    ...partialLines(catalog),
  ].join("\n");
};

const known = (value: string): string => (value === "unknown" ? "desconhecido" : value);

export const renderCommand = (command: CatalogCommand, catalog: CatalogV1): string => {
  const args = command.arguments.map(
    ({ name, required, variadic, description }) =>
      `  ${name}${variadic ? "..." : ""}${required ? " (obrigatório)" : ""}${description === undefined ? "" : `: ${description}`}`,
  );
  const options = command.options.map(
    ({ name, type, required, description }) =>
      `  --${name} (${type})${required ? " (obrigatória)" : ""}${description === undefined ? "" : `: ${description}`}`,
  );
  const { auth, env } = command.requirements;
  return [
    `${command.path.join(" ")}: ${command.summary}`,
    ...(command.description === undefined ? [] : [command.description]),
    `Origem: ${command.origin.addonId} [${command.origin.kind}]`,
    ...(args.length === 0 ? [] : ["Argumentos:", ...args]),
    ...(options.length === 0 ? [] : ["Opções:", ...options]),
    `Requisitos: sessão ${auth ? "sim" : "não"}; variáveis ${env.length === 0 ? "nenhuma" : env.join(", ")}`,
    `Saída: ${known(command.outputs)}`,
    `Efeitos: ${known(command.effects)}`,
    ...(command.examples === undefined || command.examples.length === 0
      ? []
      : ["Exemplos:", ...command.examples.map((example) => `  ${example}`)]),
    ...partialLines(catalog),
  ].join("\n");
};
