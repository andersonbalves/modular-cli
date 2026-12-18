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

describe("REQ-DIAG rendering as blocks (REQ-PRES-01)", () => {
  test("a finding is a status block with its next step as muted text", () => {
    expect(
      renderHealth([
        { check: "home", status: "ok", code: "A", message: "ok" },
        { check: "state", status: "error", code: "B", message: "ruim", nextStep: "faça" },
        { check: "registry", status: "unavailable", code: "C", message: "?" },
        { check: "config", status: "warning", code: "D", message: "atenção" },
      ]),
    ).toEqual([
      { kind: "status", level: "success", text: "home: ok" },
      { kind: "status", level: "error", text: "state: ruim" },
      { kind: "text", text: "faça", tone: "muted" },
      { kind: "status", level: "info", text: "registry: ?" },
      { kind: "status", level: "warning", text: "config: atenção" },
    ]);
  });

  test("the catalog is one table and lists the causes of a partial list", () => {
    expect(renderCatalog(catalog)).toEqual([
      {
        kind: "table",
        columns: [
          { key: "path", header: "Comando" },
          { key: "summary", header: "Resumo" },
          { key: "addon", header: "Addon" },
        ],
        rows: [
          { path: "a run", summary: "Roda", addon: "a" },
          { path: "bb", summary: "B", addon: "a" },
        ],
      },
    ]);
    expect(renderCatalog(partial)[1]).toEqual({
      kind: "section",
      title: "Lista parcial",
      blocks: [{ kind: "list", items: ["ADDON_INVALID (p)", "SNAPSHOT_CHANGED"] }],
    });
  });

  test("a command shows every declared part", () => {
    expect(renderCommand(command, catalog)).toEqual([
      { kind: "text", text: "a run: Roda" },
      { kind: "text", text: "Longa", tone: "secondary" },
      {
        kind: "keyValue",
        entries: [
          { key: "Origem", value: "a [installed]" },
          { key: "Requisitos", value: "sessão sim; variáveis HOME" },
          { key: "Saída", value: "desconhecido" },
          { key: "Efeitos", value: "read-only" },
        ],
      },
      {
        kind: "section",
        title: "Argumentos",
        blocks: [{ kind: "list", items: ["name... (obrigatório): o nome"] }],
      },
      {
        kind: "section",
        title: "Opções",
        blocks: [{ kind: "list", items: ["--all (boolean) (obrigatória)"] }],
      },
      { kind: "section", title: "Exemplos", blocks: [{ kind: "list", items: ["a run x"] }] },
    ]);
  });

  test("a command without optional parts shows only the essentials", () => {
    const { description: _description, examples: _examples, ...rest } = command;
    const bare: CatalogCommand = {
      ...rest,
      arguments: [],
      options: [],
      requirements: { auth: false, env: [] },
    };
    const blocks = renderCommand(bare, partial);
    expect(blocks.map((block) => block.kind)).toEqual(["text", "keyValue", "section"]);
    expect(blocks[1]).toMatchObject({
      entries: expect.arrayContaining([
        { key: "Requisitos", value: "sessão não; variáveis nenhuma" },
      ]),
    });
  });
});
