import { KeyHintBar } from "@modular-cli/tui-components";

export const Rodape = () => (
  <KeyHintBar
    hints={[
      { key: "↑/↓", label: "mover" },
      { key: "enter", label: "confirmar" },
      { key: "esc", label: "voltar" },
    ]}
  />
);
