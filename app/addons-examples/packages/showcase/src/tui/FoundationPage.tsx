import { Stack, Text } from "@modular-cli/tui-components";
import { EXCLUDED_EXPORTS, FOUNDATION_EXPORTS } from "../domain/completeness.js";

/** The page for what has no preview of its own: providers, hooks, helpers and what is left out. */
export const FoundationPage = () => (
  <Stack gap={1}>
    <Text>
      Providers, hooks e funções puras que sustentam os componentes. Não têm prévia própria: o Host
      entrega o tema e a largura, e cada componente os lê.
    </Text>
    <Stack>
      <Text bold>Fundação</Text>
      <Text tone="text.secondary">{FOUNDATION_EXPORTS.join(", ")}</Text>
    </Stack>
    <Stack>
      <Text bold>Fora da galeria</Text>
      {Object.entries(EXCLUDED_EXPORTS).map(([name, reason]) => (
        <Text key={name} tone="text.secondary">{`${name}: ${reason}`}</Text>
      ))}
    </Stack>
  </Stack>
);
