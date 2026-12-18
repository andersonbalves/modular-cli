import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { declarationsOf, emitDeclarations, runtimeExportNames } from "../../../test/surface.ts";

const packageRoot = join(import.meta.dirname, "..");
const snapshots = join(import.meta.dirname, "__surface__");

describe("D11 export surface snapshot", () => {
  let emitted: ReturnType<typeof emitDeclarations>;
  beforeAll(() => {
    emitted = emitDeclarations(packageRoot);
  });
  afterAll(() => emitted.dispose());

  test("REQ-TUI-10 @modular-cli/tui-components declarations", async () => {
    await expect(declarationsOf(emitted.dir, "index.d.ts")).toMatchFileSnapshot(
      join(snapshots, "main.d.ts.txt"),
    );
  });

  test("REQ-TUI-10 @modular-cli/tui-components runtime exports", async () => {
    const names = await runtimeExportNames(() => import("../src/index.js"));
    await expect(names.join("\n")).toMatchFileSnapshot(join(snapshots, "main.runtime.txt"));
  });

  test("the surface holds every component the spec names", async () => {
    const names = await runtimeExportNames(() => import("../src/index.js"));
    for (const name of [
      "Stack",
      "Row",
      "Panel",
      "Divider",
      "KeyHintBar",
      "Text",
      "Badge",
      "StatusAlert",
      "Spinner",
      "ProgressBar",
      "TaskList",
      "DataTable",
      "TreeView",
      "SelectList",
      "MultiSelectList",
      "TextInput",
      "AddonErrorBoundary",
      "mountTui",
      "renderToString",
    ]) {
      expect(names).toContain(name);
    }
  });
});
