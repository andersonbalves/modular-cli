import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { Reflection } from "../../domain/documentation/reference/api-model";

const prop = (id: number, name: string, text: string, optional = false): Reflection => ({
  id,
  name,
  kind: 1024,
  variant: "declaration",
  flags: optional ? { isOptional: true } : {},
  type: { type: "intrinsic", name: "string" },
  comment: { summary: [{ text }] },
});

const exports = [
  {
    id: 1,
    name: "Spinner",
    kind: 64,
    variant: "declaration",
    signatures: [
      {
        id: 2,
        name: "Spinner",
        parameters: [
          {
            id: 3,
            name: "props",
            type: {
              type: "reflection",
              declaration: { id: 4, name: "__type", children: [prop(5, "label", "Text.", true)] },
            },
          },
        ],
      },
    ],
  },
  {
    id: 6,
    name: "Divider",
    kind: 64,
    variant: "declaration",
    signatures: [{ id: 7, name: "Divider" }],
  },
  {
    id: 8,
    name: "PermissionDeclaration",
    kind: 256,
    variant: "declaration",
    children: [prop(9, "envName", "Variable names.")],
  },
  { id: 10, name: "Bare", kind: 256, variant: "declaration", children: [prop(11, "a", "")] },
].map((item) => ({ ...item, url: `/docs/referencia/api/x/${item.name}` }));

vi.mock("../../lib/api-reference", () => ({
  apiIndex: async () => [
    { name: "tui-components", url: "/docs/referencia/api/tui-components", exports },
    { name: "sdk", url: "/docs/referencia/api/sdk", exports },
  ],
}));

const { ApiTypeTable, ComponentProps } = await import("./type-tables");

describe("REQ-GUIDE-03 generated type tables", () => {
  it("ApiTypeTable renders the properties of an SDK type", async () => {
    const markup = renderToStaticMarkup(
      await ApiTypeTable({ package: "sdk", name: "PermissionDeclaration" }),
    );
    expect(markup).toContain("envName");
  });

  it("ComponentProps renders the props of a component", async () => {
    const markup = renderToStaticMarkup(await ComponentProps({ component: "Spinner" }));
    expect(markup).toContain("label");
  });

  it("ComponentProps says when a component takes no props", async () => {
    const markup = renderToStaticMarkup(await ComponentProps({ component: "Divider" }));
    expect(markup).toContain("não recebe props");
  });

  it("throws naming the export when the table cannot be built", async () => {
    await expect(ApiTypeTable({ package: "sdk", name: "Nope" })).rejects.toThrow('"Nope"');
    await expect(ApiTypeTable({ package: "sdk", name: "Bare" })).rejects.toThrow("a");
    await expect(ComponentProps({ component: "Bare" })).rejects.toThrow('"Bare"');
  });

  it("throws for an unknown package", async () => {
    await expect(ApiTypeTable({ package: "nope", name: "Spinner" })).rejects.toThrow("nope");
  });
});
