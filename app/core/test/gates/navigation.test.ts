import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { clearScratch, projectRoot, runNode, stageFile } from "./support.ts";

// REQ-GATE-12: the navigation check of migrated flow directories, run through the real script.

const NS = "navigation";
beforeAll(() => clearScratch(NS));
afterAll(() => clearScratch(NS));

type Files = Record<string, string>;

const runBoundaries = (id: string, files: Files) => {
  for (const [path, content] of Object.entries(files)) stageFile(`${NS}/${id}/${path}`, content);
  return runNode([
    "scripts/boundaries.ts",
    "--root",
    join(projectRoot, "test/gates/.scratch", NS, id),
  ]);
};

const MANIFEST = JSON.stringify({ name: "@modular-cli/engine", version: "0.1.0" });
const APP = "packages/engine/src/application";
const FLOW = `${APP}/addons/flows/install`;

const readme = (links: string[]): string =>
  [
    "# Install flow",
    "",
    "- [flow.mmd](./flow.mmd)",
    "",
    "| Requirement | Code | Evidence |",
    "| :--- | :--- | :--- |",
    ...links.map((link) => `| \`REQ-INST-02\` | \`flow.ts\` | [test](${link}) |`),
    "",
  ].join("\n");

/** A complete pilot: entry, diagram, README with a traceability table and a linked test. */
const pilot = (overrides: Files = {}): Files => ({
  "packages/engine/package.json": MANIFEST,
  [`${FLOW}/flow.ts`]: "export const flow = 1;\n",
  [`${FLOW}/flow.mmd`]: "flowchart TD\n  A --> B\n",
  [`${FLOW}/flow.test.ts`]: "export {};\n",
  [`${FLOW}/README.md`]: readme(["./flow.test.ts"]),
  ...overrides,
});

const without = (files: Files, path: string): Files =>
  Object.fromEntries(Object.entries(files).filter(([key]) => key !== path));

describe("REQ-GATE-12 installation flow navigation", () => {
  test("a complete pilot passes", () => {
    const result = runBoundaries("complete", pilot());
    expect(result.output).not.toContain("error ");
    expect(result.status).toBe(0);
  });

  test("a missing flow diagram fails naming the flow and the stale path", () => {
    const result = runBoundaries("no-diagram", without(pilot(), `${FLOW}/flow.mmd`));
    expect(result.status).not.toBe(0);
    expect(result.output).toContain("flow-navigation");
    expect(result.output).toContain(FLOW);
    expect(result.output).toContain(`${FLOW}/flow.mmd`);
  });

  test("a link to a moved test fails naming the flow and the stale path", () => {
    const result = runBoundaries(
      "stale-test",
      pilot({
        [`${FLOW}/README.md`]: readme(["./flow.test.ts", "../prepare-commit.flow.test.ts"]),
      }),
    );
    expect(result.status).not.toBe(0);
    expect(result.output).toContain("flow-navigation");
    expect(result.output).toContain(`${APP}/addons/flows/prepare-commit.flow.test.ts`);
    expect(result.output).toContain(FLOW);
  });

  test("a missing entry or a README without linked tests fails", () => {
    const noEntry = runBoundaries("no-entry", without(pilot(), `${FLOW}/flow.ts`));
    expect(noEntry.status).not.toBe(0);
    expect(noEntry.output).toContain(`${FLOW}/flow.ts`);

    const noTests = runBoundaries("no-tests", pilot({ [`${FLOW}/README.md`]: readme([]) }));
    expect(noTests.status).not.toBe(0);
    expect(noTests.output).toContain(`${FLOW}/README.md`);
  });

  test("a legacy flow outside the pilot keeps its structure untouched", () => {
    const result = runBoundaries("legacy", {
      ...pilot(),
      [`${APP}/boot/boot.flow.ts`]: "export const boot = 1;\n",
      [`${APP}/boot/README.md`]: "# Boot\n\n[missing](./gone.test.ts)\n",
      [`${APP}/addons/update.flow.ts`]: "export const update = 1;\n",
    });
    expect(result.output).not.toContain("error ");
    expect(result.status).toBe(0);
  });
});
