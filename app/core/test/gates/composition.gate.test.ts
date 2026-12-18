import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { clearScratch, projectRoot, runNode, stageFile } from "./support.ts";

// REQ-GATE-11: migrated application code never selects a concrete outbound adapter; a composition
// root injects it. Every case runs the real boundaries script over a staged workspace.

const NS = "composition";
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

const RULE = "composition-lazy-adapters";
const SRC = "packages/engine/src";
const FLOW_DIR = `${SRC}/application/addons/flows/install`;
const FLOW = `${FLOW_DIR}/install.flow.ts`;
const OUTBOUND = `${SRC}/adapters/outbound/npm-client.ts`;
/** From the flow file to the adapter, written as the sources write it (`.js`). */
const TO_OUTBOUND = "../../../../adapters/outbound/npm-client.js";

const workspace = (files: Files): Files => ({
  "packages/engine/package.json": JSON.stringify({ name: "@modular-cli/engine", version: "0.1.0" }),
  [OUTBOUND]:
    "export interface NpmClient { view(): void }\nexport const createNpmClient = () => ({ view() {} });\n",
  ...(FLOW in files
    ? {
        [`${FLOW_DIR}/install.flow.mmd`]: "flowchart TD\n  A --> B\n",
        [`${FLOW_DIR}/install.flow.test.ts`]: "export {};\n",
        [`${FLOW_DIR}/README.md`]:
          "# Install\n\n- [install.flow.mmd](./install.flow.mmd)\n- [test](./install.flow.test.ts)\n",
      }
    : {}),
  ...files,
});

const expectViolation = (
  result: { status: number; output: string },
  chain: readonly string[],
  kind: string,
) => {
  expect(result.status).not.toBe(0);
  const line = result.output.split("\n").find((entry) => entry.includes(RULE));
  expect(line).toBeDefined();
  expect(line).toContain(chain.join(" → "));
  expect(line).toContain(kind);
};

const expectClean = (result: { status: number; output: string }) => {
  expect(result.output).not.toContain("error ");
  expect(result.status).toBe(0);
};

describe("REQ-GATE-11 indirect factory selection", () => {
  test("a static import of a concrete adapter fails with source, destination and rule", () => {
    const result = runBoundaries(
      "static",
      workspace({
        [FLOW]: `import { createNpmClient } from "${TO_OUTBOUND}";\nexport const npm = () => createNpmClient();\n`,
      }),
    );
    expectViolation(result, [FLOW, OUTBOUND], "static import");
  });

  test("a dynamic import of a concrete adapter fails", () => {
    const result = runBoundaries(
      "dynamic",
      workspace({
        [FLOW]: `export const npm = async () => (await import("${TO_OUTBOUND}")).createNpmClient();\n`,
      }),
    );
    expectViolation(result, [FLOW, OUTBOUND], "dynamic import");
  });

  test("a re-export of a concrete adapter fails", () => {
    const result = runBoundaries(
      "re-export",
      workspace({ [FLOW]: `export { createNpmClient } from "${TO_OUTBOUND}";\n` }),
    );
    expectViolation(result, [FLOW, OUTBOUND], "re-export");
  });

  test("selection through an intermediate barrel reports the whole import chain", () => {
    const barrel = `${SRC}/application/shared/providers.ts`;
    const result = runBoundaries(
      "barrel",
      workspace({
        [barrel]: `import { createNpmClient } from "../../adapters/outbound/npm-client.js";\nexport { createNpmClient };\n`,
        [FLOW]: `import { createNpmClient } from "../../../shared/providers.js";\nexport const npm = () => createNpmClient();\n`,
      }),
    );
    expectViolation(result, [FLOW, barrel, OUTBOUND], "static import");
  });
});

test("REQ-GATE-11 the migrated module context is under the rule too", () => {
  const context = `${SRC}/application/admin-reads/build-module-context.ts`;
  const result = runBoundaries(
    "module-context",
    workspace({
      [context]: `export const npm = () => import("../../adapters/outbound/npm-client.js");\n`,
    }),
  );
  expectViolation(result, [context, OUTBOUND], "dynamic import");
});

describe("REQ-GATE-11 references that stay valid", () => {
  test("type-only imports and re-exports of an adapter pass", () => {
    const result = runBoundaries(
      "type-only",
      workspace({
        [FLOW]: [
          `import type { NpmClient } from "${TO_OUTBOUND}";`,
          `import { type NpmClient as Client } from "${TO_OUTBOUND}";`,
          `export type { NpmClient as Npm } from "${TO_OUTBOUND}";`,
          "export const use = (npm: NpmClient | Client) => npm.view();",
          "",
        ].join("\n"),
      }),
    );
    expectClean(result);
  });

  test("a cyclic re-export graph without an adapter terminates and passes", () => {
    const shared = `${SRC}/application/shared`;
    const result = runBoundaries(
      "cycle",
      workspace({
        [`${shared}/a.ts`]: `export * from "./b.js";\nexport const a = 1;\n`,
        [`${shared}/b.ts`]: `export * from "./a.js";\nexport const b = 2;\n`,
        [FLOW]: `import { a, b } from "../../../shared/a.js";\nexport const sum = a + b;\n`,
      }),
    );
    expectClean(result);
  });

  test("a deferred provider built by bootstrap and injected into the flow passes", () => {
    const result = runBoundaries(
      "lazy-provider",
      workspace({
        [`${SRC}/bootstrap/providers.ts`]: `export const providers = { npm: async () => (await import("../adapters/outbound/npm-client.js")).createNpmClient() };\n`,
        [FLOW]: `import type { NpmClient } from "${TO_OUTBOUND}";\nexport const run = async (deps: { npm: () => Promise<NpmClient> }) => (await deps.npm()).view();\n`,
      }),
    );
    expectClean(result);
  });

  test("application code outside the migrated scope keeps its current imports", () => {
    const updateDir = `${SRC}/application/addons/flows/addon-update`;
    const result = runBoundaries(
      "legacy",
      workspace({
        [`${SRC}/application/run-command/run.flow.ts`]: `import { createNpmClient } from "../../adapters/outbound/npm-client.js";\nexport const npm = () => createNpmClient();\n`,
        [`${updateDir}/addon-update.flow.ts`]: `import { createNpmClient } from "${TO_OUTBOUND}";\nexport const npm = () => createNpmClient();\n`,
        [`${updateDir}/addon-update.flow.mmd`]: "flowchart TD\n  A --> B\n",
        [`${updateDir}/addon-update.flow.test.ts`]: "export {};\n",
        [`${updateDir}/README.md`]:
          "# Update\n\n- [addon-update.flow.mmd](./addon-update.flow.mmd)\n- [test](./addon-update.flow.test.ts)\n",
      }),
    );
    expectClean(result);
  });
});
