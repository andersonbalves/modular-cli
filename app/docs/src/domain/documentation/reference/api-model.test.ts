import { describe, expect, it } from "vitest";
import {
  commentText,
  declarationText,
  formatType,
  normalizeApi,
  referencedExports,
  signature,
} from "./api-model";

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

describe("TypeDoc package normalization", () => {
  const value = { id: 2, name: "Result", kind: 4, variant: "declaration" };
  const type = { id: 3, name: "Result", kind: 2097152, variant: "declaration" };
  it("keeps same-name type and value exports on distinct routes", () => {
    const { exports } = normalizeApi("sdk", { children: [value, type] });
    expect(exports.map((item) => item.slug)).toEqual(["Result-4", "Result-2097152"]);
    expect(() => normalizeApi("sdk", { children: [value, { ...value, id: 6 }] })).toThrow(
      "rota duplicada",
    );
  });

  it("resolves aliases and preserves all overloads without prose", () => {
    const fn = {
      ...value,
      name: "decode",
      signatures: [
        { id: 4, name: "decode", type: { type: "intrinsic", name: "string" } },
        { id: 5, name: "decode", type: { type: "intrinsic", name: "number" } },
      ],
    };
    const alias = { id: 6, name: "parse", variant: "reference", target: fn.id };
    const { exports } = normalizeApi("sdk", { children: [fn, alias] });
    expect(declarationText(exports[1]!)).toBe("parse(): string\nparse(): number");
  });

  it("rejects empty, invalid or unresolved exports", () => {
    for (const input of [null, {}, { children: [] }, { children: [null] }])
      expect(() => normalizeApi("sdk", input)).toThrow();
    expect(() =>
      normalizeApi("sdk", {
        children: [{ id: 2, name: "Alias", variant: "reference", target: 99 }],
      }),
    ).toThrow("reexportação inválida");
  });
});
