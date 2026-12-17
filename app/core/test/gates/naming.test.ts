import { describe, expect, test } from "vitest";
import { classifyFlowNames } from "../../scripts/boundaries.ts";

// REQ-GATE-17: flow sources, flow diagrams and handler files carry distinct descriptive names.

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
});
