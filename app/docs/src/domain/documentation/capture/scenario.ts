import { err, ok, type Result } from "neverthrow";
import { z } from "zod";

const scenarioSchema = z.strictObject({
  id: z.string().regex(/^[a-z][a-z0-9-]{0,63}$/),
  mode: z.enum(["static", "replay"]),
  command: z.literal("modular-cli"),
  argv: z.array(z.string()).min(1).max(5),
  columns: z.number().int().min(20).max(240),
  rows: z.number().int().min(5).max(100),
  deadlineMs: z.number().int().min(100).max(120_000),
  input: z
    .array(
      z.strictObject({
        after: z.string().min(1).max(200),
        text: z.string().min(1).max(100),
        /** Extra wait before the text is written, to pace recordings meant to be watched. */
        pauseMs: z.number().int().min(0).max(5000).optional(),
      }),
    )
    .max(4),
  expected: z.array(z.string().min(1).max(500)).min(1).max(20),
  exitCode: z.number().int().min(0).max(255),
});
const documentSchema = z.strictObject({
  version: z.literal(1),
  scenarios: z.array(scenarioSchema).min(1).max(100),
});

export type Scenario = Readonly<z.infer<typeof scenarioSchema>>;
export type InvalidScenario = Readonly<{ kind: "invalid-scenario"; reason: string }>;

type Input = Readonly<{ after: string; text: string }>;
/** One command a scenario may run, with the exact mode, input and exit status it is documented with. */
type Rule = Readonly<{
  mode: Scenario["mode"];
  argv: readonly string[];
  exitCode: number;
  input: readonly Input[];
  /** Texts the scenario must expect, in this order (other expectations may sit between them). */
  anchors: readonly string[];
}>;

/** Fixed table, not patterns: widening it means widening this list in code review (ADR 0019). */
const allowed: readonly Rule[] = [
  { mode: "static", argv: ["hello", "say", "Ana"], exitCode: 0, input: [], anchors: ["Olá, Ana!"] },
  {
    mode: "replay",
    argv: ["hello", "ask"],
    exitCode: 0,
    input: [
      { after: "Qual é o seu nome?", text: "Ana\r" },
      { after: "Olá, Ana!", text: "q" },
    ],
    anchors: ["Qual é o seu nome?", "Olá, Ana!"],
  },
  { mode: "static", argv: ["showcase", "catalog"], exitCode: 0, input: [], anchors: ["Stack"] },
  {
    mode: "static",
    argv: ["showcase", "catalog", "--json"],
    exitCode: 0,
    input: [],
    anchors: ['"schemaVersion":1'],
  },
  {
    mode: "static",
    argv: ["nope"],
    exitCode: 2,
    input: [],
    anchors: ["Comando desconhecido 'nope'"],
  },
  {
    mode: "static",
    argv: ["addon", "list"],
    exitCode: 0,
    input: [],
    anchors: ["@modular-cli/self-manager"],
  },
];

/** What each `showcase blocks --kind <kind>` shows: a text that proves the right sample ran. */
export const BLOCK_ANCHORS: Readonly<Record<string, string>> = {
  status: "Operação concluída.",
  text: "Texto em tom primário.",
  table: "Papel",
  tree: "tui-components",
  keyValue: "Licença",
  section: "Seção de exemplo",
  list: "maçã",
  code: "saudacao",
};

/** The Showcase failures: argument, SDK category label and exit code (`CANCELLED` has no demo). */
export const ERROR_DEMOS: readonly (readonly [string, string, number])[] = [
  ["validation", "VALIDATION", 2],
  ["not-found", "NOT_FOUND", 4],
  ["conflict", "CONFLICT", 5],
  ["network", "NETWORK", 6],
  ["auth", "AUTH", 3],
  ["internal", "INTERNAL", 1],
];

/** The one handler `showcase blocks` shown succeeding and failing, in both forms (Respostas index). */
const blocksOutcomes: readonly Rule[] = [
  {
    mode: "static",
    argv: ["showcase", "blocks", "--kind", "status", "--json"],
    exitCode: 0,
    input: [],
    anchors: ['"ok":true'],
  },
  {
    mode: "static",
    argv: ["showcase", "blocks", "--kind", "nope"],
    exitCode: 2,
    input: [],
    anchors: ["[VALIDATION]", "Tipo de bloco desconhecido"],
  },
  {
    mode: "static",
    argv: ["showcase", "blocks", "--kind", "nope", "--json"],
    exitCode: 2,
    input: [],
    anchors: ['"ok":false', '"code":"INVALID_BLOCK_KIND"'],
  },
];

const generated: readonly Rule[] = [
  ...blocksOutcomes,
  ...Object.entries(BLOCK_ANCHORS).map(([kind, anchor]): Rule => ({
    mode: "static",
    argv: ["showcase", "blocks", "--kind", kind],
    exitCode: 0,
    input: [],
    anchors: [anchor],
  })),
  ...ERROR_DEMOS.flatMap(([category, label, exitCode]): Rule[] => [
    {
      mode: "static",
      argv: ["showcase", "errors", "--category", category],
      exitCode,
      input: [],
      anchors: [`[${label}]`, "Demonstração"],
    },
    {
      mode: "static",
      argv: ["showcase", "errors", "--category", category, "--json"],
      exitCode,
      input: [],
      anchors: ['"ok":false', `"category":"${label}"`],
    },
  ]),
];

const sameList = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((value, index) => value === b[index]);

/** True when every anchor appears in `expected`, each after the previous one. */
const inOrder = (expected: readonly string[], anchors: readonly string[]) => {
  let from = 0;
  for (const anchor of anchors) {
    const at = expected.indexOf(anchor, from);
    if (at < 0) return false;
    from = at + 1;
  }
  return true;
};

const matches = (scenario: Scenario, rule: Rule) =>
  scenario.mode === rule.mode &&
  scenario.exitCode === rule.exitCode &&
  sameList(scenario.argv, rule.argv) &&
  scenario.input.length === rule.input.length &&
  scenario.input.every(
    (item, index) =>
      item.after === rule.input[index]?.after && item.text === rule.input[index]?.text,
  ) &&
  inOrder(scenario.expected, rule.anchors);

/** Decode untrusted scenario data. The CLI command and synthetic input are deliberately allowlisted. */
export function plan(input: unknown): Result<readonly Scenario[], InvalidScenario> {
  const result = documentSchema["~standard"].validate(input);
  if (result instanceof Promise)
    return err({ kind: "invalid-scenario", reason: "asynchronous schema" });
  if (!("value" in result)) return err({ kind: "invalid-scenario", reason: "invalid schema" });
  const seen = new Set<string>();
  for (const scenario of result.value.scenarios) {
    if (seen.has(scenario.id))
      return err({ kind: "invalid-scenario", reason: "duplicate scenario id" });
    seen.add(scenario.id);
    if (![...allowed, ...generated].some((rule) => matches(scenario, rule)))
      return err({ kind: "invalid-scenario", reason: "command or input is not allowed" });
  }
  return ok(result.value.scenarios);
}
