import { describe, expect, it } from "vitest";
import { filterCatalog } from "./catalog-filter";

const items = [
  { name: "SelectList", group: "Entrada", description: "Lista de seleção única" },
  { name: "Panel", group: "Layout", description: "Moldura" },
];

describe("filtrar o catálogo", () => {
  it("combina categoria e busca sem exigir acentos ou maiúsculas", () => {
    expect(filterCatalog(items, "Entrada", " SELECAO ")).toEqual([items[0]]);
    expect(filterCatalog(items, "Layout", "selecao")).toEqual([]);
    expect(filterCatalog(items, "Todos", "panel")).toEqual([items[1]]);
    expect(filterCatalog(items, "Todos", "")).toEqual(items);
  });
});
