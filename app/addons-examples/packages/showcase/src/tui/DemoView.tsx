import type { TuiViewProps } from "@modular-cli/sdk";
import {
  KeyHintBar,
  Panel,
  Stack,
  TerminalProvider,
  Text,
  useTerminalColumns,
  type KeyHint,
} from "@modular-cli/tui-components";
import { Box, useInput } from "ink";
import { COMPONENT_ENTRIES } from "../domain/catalog.js";
import { demoExitKey, type DemoKey } from "./demo.state.js";
import { DEMOS } from "./demos/demos.js";

/** Border and padding of a `Panel`: 2 + 2 columns. */
const PANEL_CHROME = 4;

const toKey = (input: string, key: Parameters<Parameters<typeof useInput>[0]>[1]): DemoKey => {
  if (key.escape) return { name: "esc" };
  return input.length > 0 && !key.ctrl && !key.meta
    ? { name: "char", char: input }
    : { name: "other" };
};

export interface DemoScreenProps extends Pick<TuiViewProps, "onExit"> {
  /** Catalog id of the component to show, such as `SelectList`. */
  readonly component: string;
  readonly tickMs?: number;
}

/** One gallery demo alone, focused and as wide as the terminal (REQ-SHOW-10). */
export const DemoScreen = ({ component, onExit, tickMs }: DemoScreenProps) => {
  const columns = useTerminalColumns();
  const entry = COMPONENT_ENTRIES.find(({ id }) => id === component);
  const Demo = DEMOS[component];

  useInput((input, key) => {
    if (demoExitKey(component, toKey(input, key))) onExit(0);
  });

  const hints: KeyHint[] = demoExitKey(component, { name: "char", char: "q" })
    ? [
        { key: "esc", label: "sair" },
        { key: "q", label: "sair" },
      ]
    : [{ key: "esc", label: "sair" }];

  return (
    <Stack>
      <Text bold>{entry?.title ?? component}</Text>
      {entry === undefined ? null : <Text tone="text.secondary">{entry.summary}</Text>}
      <TerminalProvider columns={Math.max(10, columns - PANEL_CHROME)}>
        <Box width={columns} flexDirection="column">
          <Panel tone="accent">
            {Demo === undefined ? (
              <Text>Sem demonstração para este componente.</Text>
            ) : (
              <Demo focused {...(tickMs === undefined ? {} : { tickMs })} />
            )}
          </Panel>
        </Box>
      </TerminalProvider>
      <KeyHintBar hints={hints} />
    </Stack>
  );
};

export const View = ({ input, onExit }: TuiViewProps) => {
  const component = input.args["component"];
  return <DemoScreen component={typeof component === "string" ? component : ""} onExit={onExit} />;
};
