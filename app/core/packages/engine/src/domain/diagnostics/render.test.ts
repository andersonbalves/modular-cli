import { describe, expect, test } from "vitest";
import type { CatalogCommand, CatalogV1 } from "./catalog.js";
import { renderCatalog, renderCommand, renderHealth } from "./render.js";

const command: CatalogCommand = {
  path: ["a", "run"],
  summary: "Roda",
  description: "Longa",
  examples: ["a run x"],
  origin: { kind: "installed", addonId: "a", packageName: "p" },
  arguments: [{ name: "name", required: true, variadic: true, description: "o nome" }],
  options: [{ name: "all", type: "boolean", required: true }],
  outputs: "unknown",
  requirements: { auth: true, env: ["HOME"] },
  effects: "read-only",
};
const catalog: CatalogV1 = {
  catalogVersion: 1,
  partial: false,
  commands: [command, { ...command, path: ["bb"], summary: "B" }],
  diagnostics: [],
};
const partial: CatalogV1 = {
  ...catalog,
  partial: true,
  diagnostics: [{ code: "ADDON_INVALID", packageName: "p" }, { code: "SNAPSHOT_CHANGED" }],
};

describe("REQ-DIAG rendering", () => {
  test("health lines carry a mark and the next step", () => {
    const text = renderHealth([
      { check: "home", status: "ok", code: "A", message: "ok" },
      { check: "state", status: "error", code: "B", message: "ruim", nextStep: "faça" },
    ]);
    expect(text).toBe("✔ home: ok\n✖ state: ruim\n  faça");
  });

  test("the catalog aligns paths and lists partial causes", () => {
    expect(renderCatalog(catalog)).toBe("a run  Roda [a]\nbb     B [a]");
    expect(renderCatalog(partial)).toContain(
      "\nLista parcial:\n  ADDON_INVALID (p)\n  SNAPSHOT_CHANGED",
    );
  });

  test("a command shows every declared part", () => {
    expect(renderCommand(command, catalog).split("\n")).toEqual([
      "a run: Roda",
      "Longa",
      "Origem: a [installed]",
      "Argumentos:",
      "  name... (obrigatório): o nome",
      "Opções:",
      "  --all (boolean) (obrigatória)",
      "Requisitos: sessão sim; variáveis HOME",
      "Saída: desconhecido",
      "Efeitos: read-only",
      "Exemplos:",
      "  a run x",
    ]);
  });
});
