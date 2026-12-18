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

const readme = (links: string[], diagram = "./install.flow.mmd"): string =>
  [
    "# Install flow",
    "",
    `- [install.flow.mmd](${diagram})`,
    "",
    "| Requirement | Code | Evidence |",
    "| :--- | :--- | :--- |",
    ...links.map((link) => `| \`REQ-INST-02\` | \`install.flow.ts\` | [test](${link}) |`),
    "",
  ].join("\n");

/** A complete pilot: entry, matching diagram, README with a traceability table and a linked test. */
const pilot = (overrides: Files = {}): Files => ({
  "packages/engine/package.json": MANIFEST,
  [`${FLOW}/install.flow.ts`]: "export const flow = 1;\n",
  [`${FLOW}/install.flow.mmd`]: "flowchart TD\n  A --> B\n",
  [`${FLOW}/install.flow.test.ts`]: "export {};\n",
  [`${FLOW}/README.md`]: readme(["./install.flow.test.ts"]),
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

  test("a missing or mismatched flow diagram fails naming the flow and expected diagram", () => {
    const missing = runBoundaries("no-diagram", without(pilot(), `${FLOW}/install.flow.mmd`));
    expect(missing.status).not.toBe(0);
    expect(missing.output).toContain("flow-navigation");
    expect(missing.output).toContain(FLOW);
    expect(missing.output).toContain(`${FLOW}/install.flow.mmd`);

    const mismatched = runBoundaries("wrong-diagram", {
      ...without(pilot(), `${FLOW}/install.flow.mmd`),
      [`${FLOW}/other.flow.mmd`]: "flowchart TD\n  A --> B\n",
      [`${FLOW}/README.md`]: readme(["./install.flow.test.ts"], "./other.flow.mmd"),
    });
    expect(mismatched.status).not.toBe(0);
    expect(mismatched.output).toContain("flow-navigation");
    expect(mismatched.output).toContain(`${FLOW}/install.flow.mmd`);
  });

  test("a link to a moved test fails naming the flow and the stale path", () => {
    const result = runBoundaries(
      "stale-test",
      pilot({
        [`${FLOW}/README.md`]: readme([
          "./install.flow.test.ts",
          "../prepare-commit.flow.int.test.ts",
        ]),
      }),
    );
    expect(result.status).not.toBe(0);
    expect(result.output).toContain("flow-navigation");
    expect(result.output).toContain(`${APP}/addons/flows/prepare-commit.flow.int.test.ts`);
    expect(result.output).toContain(FLOW);
  });

  test("a missing entry, multiple entries, or a README without linked tests fails", () => {
    const noEntry = runBoundaries("no-entry", without(pilot(), `${FLOW}/install.flow.ts`));
    expect(noEntry.status).not.toBe(0);
    expect(noEntry.output).toContain("flow-navigation");
    expect(noEntry.output).toContain(FLOW);

    const multiple = runBoundaries(
      "two-entries",
      pilot({ [`${FLOW}/extra.flow.ts`]: "export const extra = 2;\n" }),
    );
    expect(multiple.status).not.toBe(0);
    expect(multiple.output).toContain("flow-navigation");
    expect(multiple.output).toContain(FLOW);

    const noTests = runBoundaries("no-tests", pilot({ [`${FLOW}/README.md`]: readme([]) }));
    expect(noTests.status).not.toBe(0);
    expect(noTests.output).toContain(`${FLOW}/README.md`);
  });

  test("a legacy flow outside the pilot keeps its structure untouched", () => {
    const result = runBoundaries("legacy", {
      ...pilot(),
      [`${APP}/boot/boot.flow.ts`]: "export const boot = 1;\n",
      [`${APP}/boot/README.md`]: "# Boot\n\n[missing](./gone.test.ts)\n",
      [`${APP}/addons/addon-update.flow.ts`]: "export const update = 1;\n",
    });
    expect(result.output).not.toContain("error ");
    expect(result.status).toBe(0);
  });
});
