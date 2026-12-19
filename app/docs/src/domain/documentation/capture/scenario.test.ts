import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { plan } from "./scenario";
import { advance, isSafe, validate } from "./validation";

const headless = {
  id: "hello-say",
  mode: "static",
  command: "modular-cli",
  argv: ["hello", "say", "Ana"],
  columns: 80,
  rows: 24,
  deadlineMs: 10_000,
  input: [],
  expected: ["Olá, Ana!"],
  exitCode: 0,
};
const replay = {
  ...headless,
  id: "hello-ask",
  mode: "replay",
  argv: ["hello", "ask"],
  input: [
    { after: "Qual é o seu nome?", text: "Ana\r" },
    { after: "Olá, Ana!", text: "q" },
  ],
  expected: ["Qual é o seu nome?", "Olá, Ana!"],
};
const document = (scenarios: unknown[]) => ({ version: 1, scenarios });

describe("REQ-DEV-14 scenario planning", () => {
  it("accepts the two explicitly authorized examples", () =>
    expect(plan(document([headless, replay])).isOk()).toBe(true));
  it("rejects extra environment, shell commands, unsafe inputs and duplicate identifiers", () => {
    for (const scenario of [
      { ...headless, env: { TOKEN: "x" } },
      { ...headless, command: "sh" },
      { ...headless, argv: ["hello", "say", "$(id)"] },
      { ...replay, input: [{ after: "Qual é o seu nome?", text: "bad\r" }] },
    ])
      expect(plan(document([scenario])).isErr()).toBe(true);
    expect(plan(document([headless, headless])).isErr()).toBe(true);
  });
});

const real = {
  catalog: {
    ...headless,
    id: "showcase-catalog",
    argv: ["showcase", "catalog"],
    expected: ["Tipo", "Stack"],
  },
  json: {
    ...headless,
    id: "showcase-catalog-json",
    argv: ["showcase", "catalog", "--json"],
    expected: ['"schemaVersion":1', '"id":"Stack"'],
  },
  unknown: {
    ...headless,
    id: "unknown-command",
    argv: ["nope"],
    expected: ["Comando desconhecido 'nope'"],
    exitCode: 2,
  },
  list: {
    ...headless,
    id: "addon-list",
    argv: ["addon", "list"],
    expected: ["Pacote", "@modular-cli/self-manager"],
  },
};

describe("REQ-DOC-10 real output scenarios", () => {
  it("accepts the Showcase catalog, its JSON form, an error and the empty addon list", () => {
    for (const scenario of Object.values(real))
      expect(plan(document([scenario])).isOk(), scenario.id).toBe(true);
  });
  it("keeps the exit code each allowed command is documented with", () => {
    expect(plan(document([{ ...real.unknown, exitCode: 0 }])).isErr()).toBe(true);
    expect(plan(document([{ ...real.catalog, exitCode: 2 }])).isErr()).toBe(true);
  });
  it("rejects commands, modes and arguments outside the table", () => {
    for (const scenario of [
      { ...real.catalog, argv: ["showcase", "progress"] },
      { ...real.catalog, argv: ["showcase", "catalog", "--debug-telemetry"] },
      { ...real.unknown, argv: ["addon", "install"] },
      { ...real.catalog, mode: "replay" },
      { ...real.list, input: [{ after: "Pacote", text: "q" }] },
      { ...real.json, expected: [] },
    ])
      expect(plan(document([scenario])).isErr()).toBe(true);
  });
  it("requires each scenario to expect its anchor text", () => {
    expect(plan(document([{ ...real.catalog, expected: ["something else"] }])).isErr()).toBe(true);
  });
});

const KINDS = ["status", "text", "table", "tree", "keyValue", "section", "list", "code"];
const CATEGORIES = [
  ["validation", "VALIDATION", 2],
  ["not-found", "NOT_FOUND", 4],
  ["conflict", "CONFLICT", 5],
  ["network", "NETWORK", 6],
  ["auth", "AUTH", 3],
  ["internal", "INTERNAL", 1],
] as const;
const block = (kind: string, anchor: string) => ({
  ...headless,
  id: `blocks-${kind.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`,
  argv: ["showcase", "blocks", "--kind", kind],
  expected: [anchor],
});
const failure = (category: string, label: string, exitCode: number, json: boolean) => ({
  ...headless,
  id: `errors-${category}${json ? "-json" : ""}`,
  argv: ["showcase", "errors", "--category", category, ...(json ? ["--json"] : [])],
  expected: json ? ['"ok":false', `"category":"${label}"`] : [`[${label}]`, "Demonstração"],
  exitCode,
});

describe("REQ-DOC-10 block and error category scenarios", () => {
  it("accepts showcase blocks --kind table", () =>
    expect(plan(document([block("table", "Papel")])).isOk()).toBe(true));
  it("accepts every block kind", () => {
    const anchors: Record<string, string> = {
      status: "Operação concluída.",
      text: "Texto em tom primário.",
      table: "Papel",
      tree: "tui-components",
      keyValue: "Licença",
      section: "Seção de exemplo",
      list: "maçã",
      code: "saudacao",
    };
    for (const kind of KINDS)
      expect(plan(document([block(kind, anchors[kind]!)])).isOk(), kind).toBe(true);
  });
  it("accepts every Showcase category with and without --json, at its exit code", () => {
    for (const [category, label, code] of CATEGORIES)
      for (const json of [false, true])
        expect(plan(document([failure(category, label, code, json)])).isOk(), category).toBe(true);
  });
  it("accepts the same handler succeeding and failing, in both forms", () => {
    const outcome = (argv: string[], expected: string[], exitCode: number) => ({
      ...headless,
      id: "blocks-outcome",
      argv,
      expected,
      exitCode,
    });
    for (const scenario of [
      outcome(["showcase", "blocks", "--kind", "status", "--json"], ['"ok":true'], 0),
      outcome(
        ["showcase", "blocks", "--kind", "nope"],
        ["[VALIDATION]", "Tipo de bloco desconhecido"],
        2,
      ),
      outcome(
        ["showcase", "blocks", "--kind", "nope", "--json"],
        ['"ok":false', '"code":"INVALID_BLOCK_KIND"'],
        2,
      ),
    ])
      expect(plan(document([scenario])).isOk(), scenario.argv.join(" ")).toBe(true);
    expect(
      plan(
        document([
          outcome(
            ["showcase", "blocks", "--kind", "nope"],
            ["[VALIDATION]", "Tipo de bloco desconhecido"],
            0,
          ),
        ]),
      ).isErr(),
    ).toBe(true);
  });
  it("rejects an unknown kind or category and a wrong exit code", () => {
    expect(plan(document([block("nope", "x")])).isErr()).toBe(true);
    expect(plan(document([failure("cancelled", "CANCELLED", 130, false)])).isErr()).toBe(true);
    expect(plan(document([failure("not-found", "NOT_FOUND", 2, false)])).isErr()).toBe(true);
    expect(
      plan(
        document([
          { ...block("table", "Papel"), argv: ["showcase", "blocks", "--kind", "table", "--x"] },
        ]),
      ).isErr(),
    ).toBe(true);
  });
});

describe("REQ-DOC-05 capture validation", () => {
  it("requires ordered rendered states and the expected exit", () => {
    const scenario = plan(document([replay]))._unsafeUnwrap()[0]!;
    expect(
      validate(scenario, {
        stdout: "",
        stderr: "",
        exitCode: 0,
        screens: ["Olá, Ana!", "Qual é o seu nome?"],
      }).isErr(),
    ).toBe(true);
    expect(
      validate(scenario, {
        stdout: "",
        stderr: "",
        exitCode: 0,
        screens: ["Olá, Ana! Qual é o seu nome?"],
      }).isErr(),
    ).toBe(true);
    expect(
      validate(scenario, {
        stdout: "",
        stderr: "",
        exitCode: 1,
        screens: ["Qual é o seu nome?", "Olá, Ana!"],
      }).isErr(),
    ).toBe(true);
    expect(
      validate(scenario, {
        stdout: "",
        stderr: "",
        exitCode: 0,
        screens: ["Qual é o seu nome?", "Olá, Ana!"],
      }).isOk(),
    ).toBe(true);
  });
  it("rejects secrets and terminal escape attacks without disclosing them", () => {
    expect(isSafe("token: very-secret", ["very-secret"])).toBe(false);
    expect(isSafe("\x1b]52;c;YWJj\x07", [])).toBe(false);
    expect(isSafe("\x1b[31mOlá\x1b[0m", [])).toBe(true);
  });
  it("ignores repeated screens and elapsed time when advancing ordered states", () => {
    fc.assert(
      fc.property(
        fc.array(fc.constant("waiting")),
        fc.array(fc.constant("prompt")),
        (before, repeated) => {
          const screens = [...before, "prompt", ...repeated, "greeting"];
          const result = screens.reduce(
            (state, screen) => advance(["prompt", "greeting"], state, screen),
            { next: 0 },
          );
          expect(result.next).toBe(2);
        },
      ),
    );
  });
});
