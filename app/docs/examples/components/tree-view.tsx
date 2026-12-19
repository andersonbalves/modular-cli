import { TreeView } from "@modular-cli/tui-components";

export const Estrutura = () => (
  <TreeView
    nodes={[
      { label: "skills", children: [{ label: "revisao-de-codigo" }, { label: "testes" }] },
      { label: "config.yaml" },
    ]}
  />
);
