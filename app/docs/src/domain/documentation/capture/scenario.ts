import { err, ok, type Result } from "neverthrow";
import { z } from "zod";

const scenarioSchema = z.strictObject({
  id: z.string().regex(/^[a-z][a-z0-9-]{0,63}$/),
  mode: z.enum(["static", "replay"]),
  command: z.literal("modular-cli"),
  argv: z.array(z.string()).min(1).max(3),
  columns: z.number().int().min(20).max(240),
  rows: z.number().int().min(5).max(100),
  deadlineMs: z.number().int().min(100).max(120_000),
  input: z
    .array(z.strictObject({ after: z.string().min(1).max(200), text: z.string().min(1).max(100) }))
    .max(4),
  expected: z.array(z.string().min(1).max(500)).min(1).max(20),
  exitCode: z.literal(0),
});
const documentSchema = z.strictObject({
  version: z.literal(1),
  scenarios: z.array(scenarioSchema).min(1).max(100),
});

export type Scenario = Readonly<z.infer<typeof scenarioSchema>>;
export type InvalidScenario = Readonly<{ kind: "invalid-scenario"; reason: string }>;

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
    const args = JSON.stringify(scenario.argv);
    const headless =
      scenario.mode === "static" &&
      args === JSON.stringify(["hello", "say", "Ana"]) &&
      scenario.input.length === 0 &&
      scenario.expected.includes("Olá, Ana!");
    const interactive =
      scenario.mode === "replay" &&
      args === JSON.stringify(["hello", "ask"]) &&
      scenario.input.length === 2 &&
      scenario.input[0]?.after === "Qual é o seu nome?" &&
      scenario.input[0]?.text === "Ana\r" &&
      scenario.input[1]?.after === "Olá, Ana!" &&
      scenario.input[1]?.text === "q" &&
      scenario.expected.indexOf("Qual é o seu nome?") >= 0 &&
      scenario.expected.indexOf("Olá, Ana!") > scenario.expected.indexOf("Qual é o seu nome?");
    if (!headless && !interactive)
      return err({ kind: "invalid-scenario", reason: "command or input is not allowed" });
  }
  return ok(result.value.scenarios);
}
