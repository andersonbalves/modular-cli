import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { classifyFlowNames } from "../../scripts/boundaries.ts";
import { clearScratch, projectRoot, runNode, stageFile } from "./support.ts";

// REQ-GATE-17: flow sources, flow diagrams and handler files carry distinct descriptive names.

const NS = "naming";
beforeAll(() => clearScratch(NS));
afterAll(() => clearScratch(NS));

const MANIFEST = JSON.stringify({ name: "@modular-cli/engine", version: "0.1.0" });

const runBoundaries = (id: string, files: Record<string, string>) => {
  stageFile(`${NS}/${id}/packages/engine/package.json`, MANIFEST);
  for (const [path, content] of Object.entries(files)) stageFile(`${NS}/${id}/${path}`, content);
  return runNode([
    "scripts/boundaries.ts",
    "--root",
    join(projectRoot, "test/gates/.scratch", NS, id),
  ]);
};

describe("REQ-GATE-17 flow and handler naming", () => {
  test("generic names fail naming the file and the expected form", () => {
    const violations = classifyFlowNames([
      "packages/engine/src/application/addons/flows/install/flow.ts",
      "packages/engine/src/application/addons/flows/install/flow.mmd",
      "packages/modules/addon-manager/src/application/flows.ts",
      "packages/modules/addon-manager/src/adapters/inbound/handlers.ts",
    ]);

    expect(violations).toHaveLength(4);
    expect(violations[0]).toContain("flow-naming");
    expect(violations[0]).toContain("packages/engine/src/application/addons/flows/install/flow.ts");
    expect(violations[0]).toContain("<name>.flow.ts");
    expect(violations[1]).toContain(
      "packages/engine/src/application/addons/flows/install/flow.mmd",
    );
    expect(violations[1]).toContain("<name>.flow.mmd");
    expect(violations[2]).toContain("packages/modules/addon-manager/src/application/flows.ts");
    expect(violations[2]).toContain("<module>.flows.ts");
    expect(violations[3]).toContain(
      "packages/modules/addon-manager/src/adapters/inbound/handlers.ts",
    );
    expect(violations[3]).toContain("<module>.handlers.ts");
  });

  test("duplicate flow or handler names fail naming both paths", () => {
    const first = "packages/engine/src/application/addons/flows/update/update.flow.ts";
    const second = "packages/engine/src/application/self/flows/update/update.flow.ts";
    const firstDiagram = "packages/engine/src/application/addons/flows/update/update.flow.mmd";
    const secondDiagram = "packages/engine/src/application/self/flows/update/update.flow.mmd";

    const violations = classifyFlowNames([first, second, firstDiagram, secondDiagram]);

    expect(violations).toHaveLength(2);
    expect(violations[0]).toContain("flow-naming");
    expect(violations[0]).toContain(first);
    expect(violations[0]).toContain(second);
    expect(violations[1]).toContain("flow-naming");
    expect(violations[1]).toContain(firstDiagram);
    expect(violations[1]).toContain(secondDiagram);
  });

  test("distinct descriptive names and standard filenames pass", () => {
    const violations = classifyFlowNames([
      "packages/engine/src/index.ts",
      "packages/engine/src/application/addons/flows/install/install.flow.ts",
      "packages/engine/src/application/addons/flows/install/install.flow.mmd",
      "packages/engine/src/application/addons/flows/install/install.flow.test.ts",
      "packages/engine/src/application/addons/flows/install/README.md",
      "packages/engine/src/application/addons/flows/addon-update/addon-update.flow.ts",
      "packages/engine/src/application/self/flows/update/self-update.flow.ts",
      "packages/modules/addon-manager/src/application/addon-manager.flows.ts",
      "packages/modules/addon-manager/src/adapters/inbound/addon-manager.handlers.ts",
      "packages/modules/config-manager/src/adapters/inbound/config-manager.handlers.ts",
    ]);

    expect(violations).toEqual([]);
  });

  test("boundaries script exits non-zero on generic or duplicate names and zero on clean trees", () => {
    const generic = runBoundaries("generic", {
      "packages/engine/src/application/boot/flow.ts": "export const boot = 1;\n",
    });
    expect(generic.status).toBe(1);
    expect(generic.output).toContain("error flow-naming:");
    expect(generic.output).toContain("packages/engine/src/application/boot/flow.ts");
    expect(generic.output).toContain("<name>.flow.ts");

    const duplicate = runBoundaries("duplicate", {
      "packages/engine/src/application/addons/update.flow.ts": "export const a = 1;\n",
      "packages/engine/src/application/self/update.flow.ts": "export const b = 2;\n",
    });
    expect(duplicate.status).toBe(1);
    expect(duplicate.output).toContain("error flow-naming:");
    expect(duplicate.output).toContain("packages/engine/src/application/addons/update.flow.ts");
    expect(duplicate.output).toContain("packages/engine/src/application/self/update.flow.ts");

    const clean = runBoundaries("clean", {
      "packages/engine/src/application/addons/addon-update.flow.ts": "export const a = 1;\n",
      "packages/engine/src/application/self/self-update.flow.ts": "export const b = 2;\n",
    });
    expect(clean.status).toBe(0);
    expect(clean.output).not.toContain("error ");
  });
});
