import { describe, expect, it } from "vitest";
import { commentText, formatType, referencedExports, signature } from "./api-reference";

describe("native API reference", () => {
  it("preserves generic defaults and type predicates", () => {
    expect(
      signature({
        id: 1,
        name: "isValue",
        typeParameter: [
          {
            id: 2,
            name: "T",
            type: { type: "intrinsic", name: "object" },
            default: { type: "reference", name: "Value" },
          },
        ],
        parameters: [{ id: 3, name: "input", type: { type: "intrinsic", name: "unknown" } }],
        type: { type: "predicate", name: "input", targetType: { type: "reference", name: "T" } },
      }),
    ).toBe("isValue<T extends object = Value>(input: unknown): input is T");
  });

  it("collects public links nested in a type without linking a recursive type to itself", () => {
    const item = {
      id: 1,
      name: "Tree",
      type: {
        type: "union",
        types: [
          { type: "reference", target: 1, name: "Tree" },
          { type: "reference", target: 2, name: "Leaf" },
        ],
      },
    };
    const leaf = { id: 2, name: "Leaf" };
    expect(referencedExports(item, [item, leaf])).toEqual([leaf]);
  });

  it("rejects unsupported types and keeps comment markup as literal text", () => {
    expect(() => formatType({ type: "newKind" })).toThrow("newKind");
    expect(commentText([{ text: "<Custom />" }])).toBe("<Custom />");
  });
});
