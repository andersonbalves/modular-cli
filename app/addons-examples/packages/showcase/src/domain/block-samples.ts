import type { Block, BlockKind } from "@modular-cli/sdk";

/** Fixed samples of each block kind: no clock, randomness or environment (REQ-SHOW-08). */
export const BLOCK_SAMPLES: Readonly<Record<BlockKind, readonly Block[]>> = {
  status: [
    { kind: "status", level: "success", text: "Operação concluída." },
    { kind: "status", level: "error", text: "Não foi possível concluir." },
    { kind: "status", level: "warning", text: "Atenção: há itens pendentes." },
    { kind: "status", level: "info", text: "Nada a fazer por enquanto." },
  ],
  text: [
    { kind: "text", text: "Texto em tom primário.", tone: "primary" },
    { kind: "text", text: "Texto em tom secundário.", tone: "secondary" },
    { kind: "text", text: "Texto em tom discreto.", tone: "muted" },
  ],
  table: [
    {
      kind: "table",
      columns: [
        { key: "name", header: "Nome" },
        { key: "role", header: "Papel" },
        { key: "active", header: "Ativo" },
      ],
      rows: [
        { name: "Ana", role: "Autora", active: true },
        { name: "Bruno", role: "Revisor", active: true },
        { name: "Carla", role: "Mantenedora", active: false },
      ],
    },
  ],
  tree: [
    {
      kind: "tree",
      nodes: [
        {
          label: "app",
          children: [
            { label: "api", children: [{ label: "sdk" }, { label: "tui-components" }] },
            { label: "core" },
          ],
        },
        { label: "docs" },
      ],
    },
  ],
  keyValue: [
    {
      kind: "keyValue",
      entries: [
        { key: "Nome", value: "showcase" },
        { key: "Versão", value: "0.1.0" },
        { key: "Licença", value: "MIT" },
      ],
    },
  ],
  section: [
    {
      kind: "section",
      title: "Seção de exemplo",
      blocks: [
        { kind: "text", text: "Uma seção agrupa blocos sob um título." },
        { kind: "list", items: ["primeiro", "segundo"] },
      ],
    },
  ],
  list: [
    { kind: "list", items: ["maçã", "banana", "caju"] },
    { kind: "list", items: ["instalar", "configurar", "executar"], ordered: true },
  ],
  code: [
    {
      kind: "code",
      language: "ts",
      text: "const saudacao = (nome: string) => `Olá, ${nome}!`;",
    },
  ],
};
