import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { clearScratch, projectRoot, runNode, stageFile } from "./support.ts";

// REQ-GATE-13: classification of test evidence, run through the real script.

const NS = "evidence";
beforeAll(() => clearScratch(NS));
afterAll(() => clearScratch(NS));

type Files = Record<string, string>;
type Config = {
  enforced?: string[];
  groups?: { test: string; reason: string; covers: string[] }[];
  exempt?: Record<string, string>;
  baseline?: string[];
};

const SRC = "packages/engine/src";
const RULE = "export const double = (value: number): number => value * 2;\n";

const run = (id: string, files: Files, config: Config = {}, args: string[] = []) => {
  const full = { enforced: [], groups: [], exempt: {}, baseline: [], ...config };
  const all = {
    "packages/engine/package.json": JSON.stringify({ name: "@modular-cli/engine" }),
    "evidence.config.ts": `export const evidenceConfig = ${JSON.stringify(full)};\n`,
    ...files,
  };
  for (const [path, content] of Object.entries(all)) stageFile(`${NS}/${id}/${path}`, content);
  return runNode([
    "scripts/evidence.ts",
    "--root",
    join(projectRoot, "test/gates/.scratch", NS, id),
    "--list",
    ...args,
  ]);
};

describe("REQ-GATE-13 test evidence classification", () => {
  test("a barrel with behavior needs evidence; a pure re-export barrel does not", () => {
    const result = run("barrel", {
      [`${SRC}/index.ts`]: `export * from "./domain/types.js";\n${RULE}`,
      [`${SRC}/domain/index.ts`]: 'export * from "./types.js";\n',
      [`${SRC}/domain/types.ts`]: "export type Id = string;\nexport const LIMIT = 3;\n",
    });
    expect(result.output).toContain(`missing ${SRC}/index.ts`);
    expect(result.output).toContain(`exempt  ${SRC}/domain/index.ts (re-export barrel`);
    expect(result.output).toContain(`exempt  ${SRC}/domain/types.ts (declarations only`);
  });

  test("a twin and a grouped test that reaches the file both count", () => {
    const result = run(
      "grouped",
      {
        [`${SRC}/domain/twin.ts`]: RULE,
        [`${SRC}/domain/twin.test.ts`]: "export {};\n",
        [`${SRC}/domain/member.ts`]: RULE,
        "packages/engine/test/suite.test.ts":
          'import { double } from "../src/domain/member.js";\ndouble(1);\n',
      },
      {
        groups: [
          {
            test: "packages/engine/test/suite.test.ts",
            reason: "integration suite",
            covers: [`${SRC}/domain/member.ts`],
          },
        ],
      },
    );
    expect(result.status).toBe(0);
    expect(result.output).toContain(`twin    ${SRC}/domain/twin.ts`);
    expect(result.output).toContain(`grouped ${SRC}/domain/member.ts (integration suite`);
  });

  test("a .js specifier reaches the .tsx source it compiles from", () => {
    const view = `${SRC}/tui/View.tsx`;
    const result = run(
      "tsx",
      {
        [view]: "export const View = () => null;\n",
        [`${SRC}/tui/views.test.tsx`]: 'import { View } from "./View.js";\nView();\n',
      },
      { groups: [{ test: `${SRC}/tui/views.test.tsx`, reason: "views", covers: [view] }] },
    );
    expect(result.output).toContain(`grouped ${view}`);
  });

  test("a group whose test never imports the file is located and the file stays missing", () => {
    const result = run(
      "unreached",
      {
        [`${SRC}/domain/member.ts`]: RULE,
        "packages/engine/test/suite.test.ts": 'import type { X } from "../src/domain/member.js";\n',
      },
      {
        enforced: [`${SRC}/domain/`],
        groups: [
          {
            test: "packages/engine/test/suite.test.ts",
            reason: "claimed",
            covers: [`${SRC}/domain/member.ts`],
          },
        ],
      },
    );
    expect(result.status).toBe(1);
    expect(result.output).toContain(
      `error evidence-unreached: packages/engine/test/suite.test.ts → ${SRC}/domain/member.ts`,
    );
    expect(result.output).toContain(`missing ${SRC}/domain/member.ts`);
  });

  test("orphan exemptions, groups and baseline entries are reported with their path", () => {
    const result = run(
      "orphan",
      { [`${SRC}/domain/kept.ts`]: RULE, [`${SRC}/domain/kept.test.ts`]: "export {};\n" },
      {
        enforced: [`${SRC}/`],
        exempt: { [`${SRC}/domain/gone.ts`]: "generated" },
        groups: [{ test: `${SRC}/gone.test.ts`, reason: "x", covers: [`${SRC}/domain/kept.ts`] }],
        baseline: [`${SRC}/domain/kept.ts`],
      },
    );
    expect(result.status).toBe(1);
    expect(result.output).toContain(`error evidence-orphan: ${SRC}/domain/gone.ts`);
    expect(result.output).toContain(`error evidence-orphan: ${SRC}/gone.test.ts`);
    expect(result.output).toContain(`warning evidence-stale-baseline: ${SRC}/domain/kept.ts`);
  });

  test("a new missing twin fails only in an enforced scope; baseline debt stays advisory", () => {
    const files = { [`${SRC}/domain/old.ts`]: RULE, [`${SRC}/domain/new.ts`]: RULE };
    const baseline = [`${SRC}/domain/old.ts`];

    const enforced = run("enforced", files, { enforced: [`${SRC}/domain/`], baseline });
    expect(enforced.status).toBe(1);
    expect(enforced.output).toContain(`error evidence-missing: ${SRC}/domain/new.ts`);
    expect(enforced.output).toContain(`warning evidence-missing: ${SRC}/domain/old.ts`);

    const report = run("report", files, { baseline });
    expect(report.status).toBe(0);
    expect(report.output).toContain(`warning evidence-missing: ${SRC}/domain/new.ts`);
  });

  test("documented exemptions keep their rationale", () => {
    const result = run(
      "exempt",
      { [`${SRC}/domain/fixtures.ts`]: RULE },
      {
        enforced: [`${SRC}/`],
        exempt: { [`${SRC}/domain/fixtures.ts`]: "test fixture" },
      },
    );
    expect(result.status).toBe(0);
    expect(result.output).toContain(`exempt  ${SRC}/domain/fixtures.ts (test fixture)`);
  });
});
