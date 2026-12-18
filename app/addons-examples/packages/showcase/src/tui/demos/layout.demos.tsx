import { Divider, KeyHintBar, Panel, Row, Stack, Text } from "@modular-cli/tui-components";

export const StackDemo = () => (
  <Stack gap={1}>
    <Text>Primeiro item</Text>
    <Text>Segundo item</Text>
    <Text>Terceiro item</Text>
  </Stack>
);

export const RowDemo = () => (
  <Row gap={2}>
    <Text>Esquerda</Text>
    <Text tone="text.secondary">Centro</Text>
    <Text tone="text.muted">Direita</Text>
  </Row>
);

export const PanelDemo = () => (
  <Stack>
    <Panel title="Borda neutra">
      <Text>Conteúdo do painel.</Text>
    </Panel>
    <Panel title="Sucesso" tone="status.success">
      <Text>Painel com tom de status.</Text>
    </Panel>
    <Panel title="Erro" tone="status.error">
      <Text>Outro tom, outra cor de borda.</Text>
    </Panel>
  </Stack>
);

export const DividerDemo = () => (
  <Stack>
    <Text>Acima da linha</Text>
    <Divider />
    <Text>Abaixo da linha</Text>
  </Stack>
);

export const KeyHintBarDemo = () => (
  <KeyHintBar
    hints={[
      { key: "↑/↓", label: "mover" },
      { key: "enter", label: "confirmar" },
      { key: "esc", label: "voltar" },
    ]}
  />
);
