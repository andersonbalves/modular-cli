import { Divider, Stack, Text } from "@modular-cli/tui-components";

export const Detalhes = () => (
  <Stack>
    <Text bold>Resumo</Text>
    <Divider />
    <Text tone="text.secondary">Última sincronização há 2 minutos.</Text>
  </Stack>
);
