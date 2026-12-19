import { describe, expect, it } from "vitest";
import type { Reflection } from "./api-model";
import { typeTableErrorMessage, typeTableRows, type TypeTableApi } from "./type-table";

const doc = (text: string, defaultValue?: string): Reflection["comment"] => ({
  summary: [{ text }],
  ...(defaultValue === undefined
    ? {}
    : { blockTags: [{ tag: "@defaultValue", content: [{ text: defaultValue }] }] }),
});

const prop = (
  id: number,
  name: string,
  type: Reflection["type"],
  comment?: Reflection["comment"],
  optional = false,
  line = id,
): Reflection =>
  ({
    id,
    name,
    kind: 1024,
    variant: "declaration",
    flags: optional ? { isOptional: true } : {},
    type,
    sources: [{ line }],
    ...(comment === undefined ? {} : { comment }),
  }) as Reflection;

const exported = (node: Reflection): TypeTableApi["exports"][number] => ({
  ...node,
  url: `/docs/referencia/api/pkg/${node.name}`,
});

const item: Reflection = {
  id: 10,
  name: "SelectItem",
  kind: 256,
  variant: "declaration",
  children: [prop(11, "label", { type: "intrinsic", name: "string" }, doc("Text of the row."))],
};

const listProps: Reflection = {
  id: 20,
  name: "ListProps",
  kind: 256,
  variant: "declaration",
  typeParameter: [{ id: 21, name: "T" }],
  children: [
    prop(
      23,
      "visibleCount",
      { type: "intrinsic", name: "number" },
      doc("Rows shown at once.", "`7`"),
      true,
    ),
    prop(
      22,
      "items",
      {
        type: "typeOperator",
        operator: "readonly",
        target: {
          type: "array",
          elementType: {
            type: "reference",
            target: 10,
            name: "SelectItem",
            typeArguments: [{ type: "reference", target: 21, name: "T" }],
          },
        },
      },
      doc("The rows."),
    ),
  ],
};

const signatureOf = (parameterType: Reflection["type"]): Reflection["type"] => ({
  type: "reflection",
  declaration: {
    id: 90,
    name: "__type",
    signatures: [
      {
        id: 91,
        name: "__type",
        parameters: [{ id: 92, name: "props", type: parameterType }],
        type: { type: "intrinsic", name: "unknown" },
      },
    ],
  },
});

const list: Reflection = {
  id: 30,
  name: "List",
  kind: 32,
  variant: "declaration",
  type: signatureOf({ type: "reference", target: 20, name: "ListProps" }),
};

const spinner: Reflection = {
  id: 40,
  name: "Spinner",
  kind: 64,
  variant: "declaration",
  signatures: [
    {
      id: 41,
      name: "Spinner",
      parameters: [
        {
          id: 42,
          name: "props",
          type: {
            type: "reflection",
            declaration: {
              id: 43,
              name: "__type",
              children: [
                prop(44, "label", { type: "intrinsic", name: "string" }, doc("Text."), true),
              ],
            },
          },
        },
      ],
    },
  ],
};

const block: Reflection = {
  id: 50,
  name: "Block",
  kind: 2097152,
  variant: "declaration",
  type: {
    type: "union",
    types: ["status", "text"].map((kind, index) => ({
      type: "reflection",
      declaration: {
        id: 51 + index * 10,
        name: "__type",
        children: [
          prop(52 + index * 10, "kind", { type: "literal", value: kind }, doc("Block kind.")),
          prop(53 + index * 10, "text", { type: "intrinsic", name: "string" }, doc(`${kind} text`)),
        ],
      },
    })),
  },
};

const divider: Reflection = {
  id: 60,
  name: "Divider",
  kind: 64,
  variant: "declaration",
  signatures: [{ id: 61, name: "Divider", type: { type: "intrinsic", name: "unknown" } }],
};

const sized: Reflection = {
  id: 65,
  name: "Sized",
  kind: 256,
  variant: "declaration",
  children: [
    prop(
      66,
      "width",
      { type: "intrinsic", name: "number" },
      doc("Width.", "```ts\nthe terminal width\n```"),
      true,
    ),
  ],
};

const undocumented: Reflection = {
  id: 70,
  name: "Bare",
  kind: 256,
  variant: "declaration",
  children: [
    prop(71, "a", { type: "intrinsic", name: "string" }),
    prop(72, "b", { type: "intrinsic", name: "string" }, doc("Has one.")),
    prop(73, "c", { type: "intrinsic", name: "string" }, doc("  ")),
  ],
};

const alias: Reflection = {
  id: 80,
  name: "Name",
  kind: 2097152,
  variant: "declaration",
  type: { type: "intrinsic", name: "string" },
};

const api: TypeTableApi = {
  exports: [item, listProps, list, spinner, block, divider, sized, undocumented, alias].map(
    exported,
  ),
};

describe("typeTableRows", () => {
  it("lists the properties of an interface", () => {
    expect(typeTableRows(api, "SelectItem")._unsafeUnwrap()).toEqual([
      { name: "label", type: "string", required: true, description: "Text of the row." },
    ]);
  });

  it("keeps source order, reads @defaultValue and links a referenced export", () => {
    const rows = typeTableRows(api, "ListProps")._unsafeUnwrap();
    expect(rows.map(({ name }) => name)).toEqual(["items", "visibleCount"]);
    expect(rows[0]).toEqual({
      name: "items",
      type: "readonly SelectItem<T>[]",
      required: true,
      description: "The rows.",
      link: "/docs/referencia/api/pkg/SelectItem",
    });
    expect(rows[1]).toMatchObject({ required: false, default: "7" });
  });

  it("resolves a component's props from its first parameter, through a reference", () => {
    expect(typeTableRows(api, "List")._unsafeUnwrap()).toEqual(
      typeTableRows(api, "ListProps")._unsafeUnwrap(),
    );
  });

  it("resolves inline props of a function export", () => {
    expect(typeTableRows(api, "Spinner")._unsafeUnwrap()).toEqual([
      { name: "label", type: "string", required: false, description: "Text." },
    ]);
  });

  it("a component without parameters has no rows", () => {
    expect(typeTableRows(api, "Divider")._unsafeUnwrap()).toEqual([]);
  });

  it("reads a prose @defaultValue that TypeDoc wrapped in a code fence", () => {
    expect(typeTableRows(api, "Sized")._unsafeUnwrap()[0]?.default).toBe("the terminal width");
  });

  it("picks one member of a discriminated union by kind", () => {
    const rows = typeTableRows(api, "Block", { kind: "text" })._unsafeUnwrap();
    expect(rows.map(({ name, description }) => [name, description])).toEqual([
      ["kind", "Block kind."],
      ["text", "text text"],
    ]);
    expect(typeTableRows(api, "Block", { kind: "nope" })._unsafeUnwrapErr()).toEqual({
      type: "no-properties",
      name: "Block",
    });
  });

  it("fails for an unknown export", () => {
    expect(typeTableRows(api, "Nope")._unsafeUnwrapErr()).toEqual({
      type: "unknown-export",
      name: "Nope",
    });
  });

  it("fails for an export without properties", () => {
    expect(typeTableRows(api, "Name")._unsafeUnwrapErr()).toEqual({
      type: "no-properties",
      name: "Name",
    });
    expect(typeTableRows(api, "Block")._unsafeUnwrapErr()).toEqual({
      type: "no-properties",
      name: "Block",
    });
  });

  it("fails naming each property without a description", () => {
    const error = typeTableRows(api, "Bare")._unsafeUnwrapErr();
    expect(error).toEqual({ type: "missing-descriptions", name: "Bare", properties: ["a", "c"] });
    expect(typeTableErrorMessage(error)).toContain("Bare");
    expect(typeTableErrorMessage(error)).toContain("a, c");
  });
});
