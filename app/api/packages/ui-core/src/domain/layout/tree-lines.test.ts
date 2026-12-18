import { describe, expect, test } from "vitest";
import { treeLines } from "./tree-lines.js";

describe("REQ-TUI-05 tree lines", () => {
  test("draws connectors and depth for nested nodes", () => {
    const nodes = [{ label: "a", children: [{ label: "b" }] }, { label: "c" }];
    expect(treeLines(nodes)).toEqual([
      { text: "├─ a", depth: 0 },
      { text: "│  └─ b", depth: 1 },
      { text: "└─ c", depth: 0 },
    ]);
  });
});
