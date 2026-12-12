import type { CommandNode } from "@modular-cli/engine";
import { describe, expect, test } from "vitest";
import { nodeAtPath, parentPath, selectorItems } from "./group-selector.js";

const cmd = (summary: string) =>
  ({ source: {} as never, data: { path: [], summary, args: [], options: [] } }) as never;
const tree: CommandNode[] = [
  {
    segment: "a",
    children: [
      { segment: "x", command: cmd("Faz x"), children: [] },
      { segment: "y", children: [] },
    ],
  },
  { segment: "solo", command: cmd("Direto"), children: [] },
];

describe("group selector items", () => {
  test("the root lists groups with a child count and commands with their summary", () => {
    expect(selectorItems(tree, [])).toEqual([
      { label: "a ›", hint: "2 comandos ou grupos", kind: "group", path: ["a"] },
      { label: "solo", hint: "Direto", kind: "command", path: ["solo"] },
    ]);
  });

  test("a group lists its children; singular hint for one child", () => {
    expect(selectorItems(tree, ["a"])).toEqual([
      { label: "x", hint: "Faz x", kind: "command", path: ["a", "x"] },
      { label: "y ›", hint: "0 comandos ou grupos", kind: "group", path: ["a", "y"] },
    ]);
    expect(
      selectorItems([{ segment: "g", children: [{ segment: "k", children: [] }] }], [])[0]!.hint,
    ).toBe("1 comando ou grupo");
  });

  test("an unknown path lists nothing", () => {
    expect(selectorItems(tree, ["zzz"])).toEqual([]);
    expect(nodeAtPath(tree, ["a", "nope"])).toBeUndefined();
    expect(nodeAtPath(tree, ["a", "x"])?.segment).toBe("x");
  });

  test("parentPath is undefined at the root", () => {
    expect(parentPath([])).toBeUndefined();
    expect(parentPath(["a", "b"])).toEqual(["a"]);
    expect(parentPath(["a"])).toEqual([]);
  });
});
