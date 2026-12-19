import { Panel, Text } from "@modular-cli/tui-components";

export const Aviso = () => (
  <Panel title="Atenção" tone="status.warning">
    <Text>A sessão expira em 5 minutos.</Text>
  </Panel>
);
