import { Stack, Text } from "@modular-cli/tui-components";

export const Resumo = () => (
  <Stack gap={1}>
    <Text bold>Skills instaladas</Text>
    <Text tone="text.secondary">3 ativas, 1 desativada</Text>
  </Stack>
);
