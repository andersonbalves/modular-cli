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
  exempt?: Record<string, string>;
  baseline?: string[];
};

const SRC = "packages/engine/src";
const RULE = "export const double = (value: number): number => value * 2;\n";

const run = (id: string, files: Files, config: Config = {}, args: string[] = []) => {
  const full = { enforced: [], exempt: {}, baseline: [], ...config };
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

  test("a grouped suite or a typed suite is not a twin", () => {
    const member = `${SRC}/domain/member.ts`;
    const result = run(
      "not-a-twin",
      {
        [`${SRC}/domain/twin.ts`]: RULE,
        [`${SRC}/domain/twin.test.ts`]: "export {};\n",
        [member]: RULE,
        [`${SRC}/domain/member.int.test.ts`]: 'import { double } from "./member.js";\n',
        "packages/engine/test/suite.int.test.ts":
          'import { double } from "../src/domain/member.js";\ndouble(1);\n',
      },
      { enforced: [`${SRC}/domain/`] },
    );
    expect(result.status).toBe(1);
    expect(result.output).toContain(`twin    ${SRC}/domain/twin.ts`);
    expect(result.output).toContain(`error evidence-missing: ${member}`);
  });

  test("orphan exemptions and stale baseline entries are reported with their path", () => {
    const result = run(
      "orphan",
      { [`${SRC}/domain/kept.ts`]: RULE, [`${SRC}/domain/kept.test.ts`]: "export {};\n" },
      {
        enforced: [`${SRC}/`],
        exempt: { [`${SRC}/domain/gone.ts`]: "generated" },
        baseline: [`${SRC}/domain/kept.ts`],
      },
    );
    expect(result.status).toBe(1);
    expect(result.output).toContain(`error evidence-orphan: ${SRC}/domain/gone.ts`);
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

describe("REQ-GATE-18 test type in the filename", () => {
  const BODY = "export {};\n";
  const source = { [`${SRC}/domain/rule.ts`]: RULE, [`${SRC}/domain/rule.test.ts`]: BODY };

  test.each(["integration", "registry", "spec"])(
    "the retired .%s.test suffix fails naming the accepted ones",
    (suffix) => {
      const path = `${SRC}/domain/rule.${suffix}.test.ts`;
      const result = run(`retired-${suffix}`, { ...source, [path]: BODY });
      expect(result.status).toBe(1);
      expect(result.output).toContain(`error test-naming: ${path}`);
      expect(result.output).toContain(".test, .int.test, .pbt.test, .contract.test or .gate.test");
    },
  );

  test("a plain test without a source of the same name fails, in src/ or test/", () => {
    const stray = `${SRC}/domain/stray.test.ts`;
    const outside = "packages/engine/test/suite.test.ts";
    const result = run("plain", { ...source, [stray]: BODY, [outside]: BODY });
    expect(result.status).toBe(1);
    expect(result.output).toContain(`error test-naming: ${stray} (no source named`);
    expect(result.output).toContain(`error test-naming: ${outside} (no source named`);
  });

  test("typed suffixes, flow and state twins and .tsx sources are accepted", () => {
    const result = run("accepted", {
      ...source,
      [`${SRC}/domain/login.flow.ts`]: RULE,
      [`${SRC}/domain/login.flow.test.ts`]: BODY,
      [`${SRC}/tui/View.tsx`]: RULE,
      [`${SRC}/tui/View.test.tsx`]: BODY,
      [`${SRC}/domain/scenario.int.test.ts`]: BODY,
      [`${SRC}/domain/scenario.pbt.test.ts`]: 'import fc from "fast-check";\n',
      [`${SRC}/domain/scenario.contract.test.ts`]: BODY,
      "test/gates/boundaries.gate.test.ts": BODY,
    });
    expect(result.status).toBe(0);
    expect(result.output).not.toContain("test-naming");
  });

  test("fast-check outside a .pbt.test file fails naming the file", () => {
    const twin = `${SRC}/domain/rule.test.ts`;
    const result = run("property", {
      ...source,
      [twin]: 'import fc from "fast-check";\n',
      "test/gates/tool.gate.test.ts": 'import * as fc from "fast-check";\n',
    });
    expect(result.status).toBe(1);
    expect(result.output).toContain(`error test-naming: ${twin} (imports fast-check`);
    expect(result.output).toContain("error test-naming: test/gates/tool.gate.test.ts");
  });

  test.each([
    ["a dynamic import", 'export const load = () => import("fast-check");\n'],
    ["a re-export", 'export * from "fast-check";\n'],
    ["a named re-export", 'export { test } from "@fast-check/vitest";\n'],
    ["a @fast-check package", 'import { test } from "@fast-check/vitest";\n'],
  ])("fast-check reached through %s fails too", (label, content) => {
    const twin = `${SRC}/domain/rule.test.ts`;
    const result = run(`indirect-${label.replaceAll(/\W+/g, "-")}`, {
      ...source,
      [twin]: content,
    });
    expect(result.status).toBe(1);
    expect(result.output).toContain(`error test-naming: ${twin} (imports fast-check`);
  });

  test("test files are checked in every directory of the project", () => {
    const tool = "experimental/replay/compare.test.ts";
    const result = run("anywhere", { ...source, [tool]: 'import fc from "fast-check";\n' });
    expect(result.status).toBe(1);
    expect(result.output).toContain(`error test-naming: ${tool}`);
  });
});
