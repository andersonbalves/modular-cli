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

describe("REQ-DEV-11 scenario planning", () => {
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
