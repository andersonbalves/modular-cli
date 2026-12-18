import { BLOCK_KINDS } from "@modular-cli/sdk";
import * as tuiComponents from "@modular-cli/tui-components";
import { describe, expect, test } from "vitest";
import { BLOCK_ENTRIES, COMPONENT_ENTRIES, UI_ENTRIES } from "./catalog.js";
import {
  EXCLUDED_EXPORTS,
  FOUNDATION_EXPORTS,
  UI_METHODS,
  checkCompleteness,
  type CompletenessInput,
} from "./completeness.js";

const tree = (): CompletenessInput => ({
  exports: Object.keys(tuiComponents),
  blockKinds: BLOCK_KINDS,
  uiMethods: UI_METHODS,
  shownComponents: COMPONENT_ENTRIES.map(({ id }) => id),
  shownBlockKinds: BLOCK_ENTRIES.map(({ title }) => title),
  shownUiMethods: UI_ENTRIES.map(({ title }) => title.replace("ui.", "")),
  foundation: FOUNDATION_EXPORTS,
  excluded: EXCLUDED_EXPORTS,
});

describe("completeness guard", () => {
  test("REQ-SHOW-03 the tree is complete", () => {
    expect(checkCompleteness(tree())).toEqual([]);
  });

  test("REQ-SHOW-03 a new component without an example fails naming the export", () => {
    const input = { ...tree(), exports: [...tree().exports, "Gauge"] };
    expect(checkCompleteness(input)).toEqual([
      { code: "UNCLASSIFIED_EXPORT", name: "Gauge", message: expect.stringContaining("Gauge") },
    ]);
  });

  test("REQ-SHOW-03 a stale exclusion fails naming the entry", () => {
    const input = { ...tree(), excluded: { ...EXCLUDED_EXPORTS, Gone: "removed upstream" } };
    expect(checkCompleteness(input)).toEqual([
      { code: "STALE_ENTRY", name: "Gone", message: expect.stringContaining("Gone") },
    ]);
  });

  test("REQ-SHOW-03 a new block kind that is not demonstrated fails naming the kind", () => {
    const input = { ...tree(), blockKinds: [...BLOCK_KINDS, "chart"] };
    expect(checkCompleteness(input)).toEqual([
      { code: "BLOCK_KIND_NOT_SHOWN", name: "chart", message: expect.stringContaining("chart") },
    ]);
  });

  test("REQ-SHOW-03 a new ui method that is not demonstrated fails naming the method", () => {
    const input = { ...tree(), uiMethods: [...UI_METHODS, "table"] };
    expect(checkCompleteness(input)).toEqual([
      { code: "UI_METHOD_NOT_SHOWN", name: "table", message: expect.stringContaining("table") },
    ]);
  });
});
