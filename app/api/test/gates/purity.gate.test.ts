import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { clearScratch, lint, stageFixture } from "./support.ts";

beforeAll(() => clearScratch("purity"));
afterAll(() => clearScratch("purity"));

const DOMAIN = "packages/sdk/src/domain";
const STATE = "packages/tui-components/src";
const UI_CORE = "packages/ui-core/src/domain";

type Violation = { fixture: string; target: string; forbidden: string };

const violations: Violation[] = [
  { fixture: "purity-date-now.ts", target: `${DOMAIN}/clock.ts`, forbidden: "Date.now" },
  { fixture: "purity-process.ts", target: `${DOMAIN}/env.ts`, forbidden: "process" },
  { fixture: "purity-node-fs.ts", target: `${DOMAIN}/files.ts`, forbidden: "node:fs" },
  { fixture: "purity-math-random.ts", target: `${DOMAIN}/dice.ts`, forbidden: "Math.random" },
  { fixture: "purity-random-uuid.ts", target: `${DOMAIN}/ids.ts`, forbidden: "randomUUID" },
  { fixture: "purity-console.ts", target: `${DOMAIN}/log.ts`, forbidden: "console" },
  { fixture: "purity-react.ts", target: `${DOMAIN}/ui.ts`, forbidden: "react" },
  { fixture: "purity-ink.ts", target: `${STATE}/menu.state.ts`, forbidden: "ink" },
  { fixture: "purity-react.ts", target: `${STATE}/menu.state.ts`, forbidden: "react" },
  { fixture: "purity-node-fs.ts", target: `${UI_CORE}/files.ts`, forbidden: "node:fs" },
  { fixture: "purity-process.ts", target: `${UI_CORE}/env.ts`, forbidden: "process" },
  { fixture: "purity-date-now.ts", target: `${UI_CORE}/clock.ts`, forbidden: "Date.now" },
  { fixture: "purity-react.ts", target: `${UI_CORE}/view.ts`, forbidden: "react" },
  { fixture: "purity-ink.ts", target: `${UI_CORE}/view.tsx`, forbidden: "ink" },
];

describe("quality gates: purity guards", () => {
  test.each(violations)(
    "REQ-GATE-07 $forbidden in $target fails lint naming the file and the forbidden item",
    ({ fixture, target, forbidden }) => {
      const file = stageFixture(fixture, `purity/${target}`);
      const result = lint(file);
      expect(result.status).not.toBe(0);
      expect(result.output).toContain(file);
      expect(result.output).toContain(forbidden);
    },
  );

  test("REQ-GATE-07 a pure domain file passes, including new Date(epochMs)", () => {
    const file = stageFixture("purity-pure.ts", `purity/${DOMAIN}/pure.ts`);
    expect(lint(file).status).toBe(0);
  });

  test("REQ-GATE-07 the same effects are allowed outside domain and state files", () => {
    const file = stageFixture(
      "purity-allowed-in-shell.ts",
      "purity/packages/sdk/src/adapters/outbound/clock.ts",
    );
    expect(lint(file).status).toBe(0);
  });
});
