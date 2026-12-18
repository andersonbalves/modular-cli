import type { Block, StatusBlockLevel } from "@modular-cli/sdk";
import type { CatalogCommand, CatalogV1 } from "./catalog.js";
import type { CheckStatus, Finding } from "./health.js";

const LEVELS: Readonly<Record<CheckStatus, StatusBlockLevel>> = {
  ok: "success",
  warning: "warning",
  error: "error",
  unavailable: "info",
};

/** One `status` per finding, followed by its next step as muted text. */
export const renderHealth = (findings: readonly Finding[]): readonly Block[] =>
  findings.flatMap(({ status, check, message, nextStep }): Block[] => [
    { kind: "status", level: LEVELS[status], text: `${check}: ${message}` },
    ...(nextStep === undefined ? [] : [{ kind: "text", text: nextStep, tone: "muted" } as const]),
  ]);

const partialBlocks = (catalog: CatalogV1): readonly Block[] =>
  catalog.partial
    ? [
        {
          kind: "section",
          title: "Lista parcial",
          blocks: [
            {
              kind: "list",
              items: catalog.diagnostics.map(
                ({ code, packageName }) =>
                  `${code}${packageName === undefined ? "" : ` (${packageName})`}`,
              ),
            },
          ],
        },
      ]
    : [];

export const renderCatalog = (catalog: CatalogV1): readonly Block[] => [
  {
    kind: "table",
    columns: [
      { key: "path", header: "Comando" },
      { key: "summary", header: "Resumo" },
      { key: "addon", header: "Addon" },
    ],
    rows: catalog.commands.map(({ path, summary, origin }) => ({
      path: path.join(" "),
      summary,
      addon: origin.addonId,
    })),
  },
  ...partialBlocks(catalog),
];

const known = (value: string): string => (value === "unknown" ? "desconhecido" : value);

const section = (title: string, items: readonly string[]): readonly Block[] =>
  items.length === 0 ? [] : [{ kind: "section", title, blocks: [{ kind: "list", items }] }];

export const renderCommand = (command: CatalogCommand, catalog: CatalogV1): readonly Block[] => {
  const args = command.arguments.map(
    ({ name, required, variadic, description }) =>
      `${name}${variadic ? "..." : ""}${required ? " (obrigatório)" : ""}${description === undefined ? "" : `: ${description}`}`,
  );
  const options = command.options.map(
    ({ name, type, required, description }) =>
      `--${name} (${type})${required ? " (obrigatória)" : ""}${description === undefined ? "" : `: ${description}`}`,
  );
  const { auth, env } = command.requirements;
  return [
    { kind: "text", text: `${command.path.join(" ")}: ${command.summary}` },
    ...(command.description === undefined
      ? []
      : [{ kind: "text", text: command.description, tone: "secondary" } as const]),
    {
      kind: "keyValue",
      entries: [
        { key: "Origem", value: `${command.origin.addonId} [${command.origin.kind}]` },
        {
          key: "Requisitos",
          value: `sessão ${auth ? "sim" : "não"}; variáveis ${env.length === 0 ? "nenhuma" : env.join(", ")}`,
        },
        { key: "Saída", value: known(command.outputs) },
        { key: "Efeitos", value: known(command.effects) },
      ],
    },
    ...section("Argumentos", args),
    ...section("Opções", options),
    ...section("Exemplos", command.examples ?? []),
    ...partialBlocks(catalog),
  ];
};
