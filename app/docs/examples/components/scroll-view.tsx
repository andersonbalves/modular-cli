import type { TuiViewProps } from "@modular-cli/sdk";
import { ScrollView, Text, useScreen } from "@modular-cli/tui-components";
import { Box } from "ink";

export const View = (_props: TuiViewProps) => {
  const { rows } = useScreen();
  return (
    <Box flexDirection="column" height={rows}>
      <ScrollView active>
        {Array.from({ length: 100 }, (_, i) => (
          <Text key={i}>{`linha ${i + 1}`}</Text>
        ))}
      </ScrollView>
      <Text tone="text.muted">pgup e pgdown rolam</Text>
    </Box>
  );
};
