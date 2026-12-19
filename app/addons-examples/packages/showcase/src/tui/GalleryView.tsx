import { exitCodeOf, type CliError, type TuiViewProps } from "@modular-cli/sdk";
import {
  AddonErrorBoundary,
  KeyHintBar,
  Panel,
  Row,
  Stack,
  TerminalProvider,
  Text,
  ThemeProvider,
  useTerminalColumns,
} from "@modular-cli/tui-components";
import { Box, useInput } from "ink";
import { useRef, useState, type ComponentType } from "react";
import { COMPONENT_ENTRIES, type CatalogEntry } from "../domain/catalog.js";
import { DEMOS } from "./demos/demos.js";
import type { DemoProps } from "./demos/demo-types.js";
import { FoundationPage } from "./FoundationPage.js";
import {
  initialGalleryState,
  reduceGallery,
  type GalleryKey,
  type GalleryState,
  type GalleryStep,
} from "./gallery.state.js";

const FOUNDATION_ID = "__foundation__";
const FOUNDATION: CatalogEntry = {
  id: FOUNDATION_ID,
  kind: "component",
  title: "Fundação",
  summary: "Providers, hooks e funções puras que sustentam os componentes.",
  props: [],
  where: "showcase gallery",
};

const LIST_WIDTH = 22;
/** Border and padding of a `Panel`: 2 + 2 columns. */
const PANEL_CHROME = 4;
/** What the list column, the gap and the margins take from the terminal width. */
const SIDE_CHROME = LIST_WIDTH + 3;

const toKey = (
  input: string,
  key: Parameters<Parameters<typeof useInput>[0]>[1],
): GalleryKey | undefined => {
  if (key.ctrl) return undefined;
  if (key.upArrow) return { name: "up" };
  if (key.downArrow) return { name: "down" };
  if (key.return) return { name: "enter" };
  if (key.escape) return { name: "esc" };
  return input.length > 0 && !key.meta ? { name: "char", char: input } : undefined;
};

export interface GalleryScreenProps extends Pick<TuiViewProps, "onExit"> {
  readonly entries?: readonly CatalogEntry[];
  readonly demos?: Readonly<Record<string, ComponentType<DemoProps>>>;
  readonly tickMs?: number;
}

const helpLines = [
  "↑/↓ ou j/k  move a seleção",
  "enter       entra na prévia (campos e animações respondem às próprias teclas)",
  "esc         volta à lista; na lista, sai",
  "t           alterna o tema da prévia (escuro/claro)",
  "c           liga ou desliga a cor da prévia",
  "w           alterna a largura da prévia: 40, 60, 80, 120 ou automática",
  "?           abre ou fecha esta ajuda",
  "ctrl+c      cancela",
];

export const GalleryScreen = ({
  onExit,
  entries = COMPONENT_ENTRIES,
  demos = DEMOS,
  tickMs,
}: GalleryScreenProps) => {
  const items = [...entries, FOUNDATION];
  // The ref holds the latest state, so keys that arrive together are not reduced against a stale one.
  const latest = useRef<GalleryState>(initialGalleryState(items.length));
  const [state, setState] = useState<GalleryState>(latest.current);
  const columns = useTerminalColumns();
  const selected = items[state.selected] ?? FOUNDATION;

  useInput((input, key) => {
    const mapped = toKey(input, key);
    if (mapped === undefined) return;
    const current = latest.current;
    // A focused text field owns "?" (it is typed there), as it does for the Host.
    const typing =
      current.focus === "preview" &&
      (items[current.selected]?.id === "TextInput" ||
        items[current.selected]?.id === "PromptInput");
    if (typing && mapped.name === "char" && mapped.char === "?") return;
    const step: GalleryStep = reduceGallery(current, mapped);
    if (step.effect.type === "exit") {
      onExit(step.effect.code);
      return;
    }
    latest.current = step.state;
    setState(step.state);
  });

  const available = Math.max(PANEL_CHROME + 10, columns - SIDE_CHROME);
  const wanted = state.width === "auto" ? available : state.width;
  const previewWidth = Math.min(wanted, available);
  const clipped = state.width !== "auto" && state.width > available;
  const Demo = demos[selected.id];

  const onBoundaryError = (error: CliError) => onExit(exitCodeOf(error));

  return (
    <Stack>
      <Row gap={1}>
        <Box width={LIST_WIDTH} flexDirection="column">
          <Panel title="Componentes">
            {items.map((entry, index) => (
              <Text
                key={entry.id}
                tone={index === state.selected ? "selection" : "text.primary"}
                bold={index === state.selected}
              >
                {`${index === state.selected ? "❯" : " "} ${entry.title}`}
              </Text>
            ))}
          </Panel>
        </Box>
        <Box flexDirection="column">
          {state.helpOpen ? (
            <Panel title="Ajuda">
              {helpLines.map((line) => (
                <Text key={line}>{line}</Text>
              ))}
            </Panel>
          ) : (
            <Stack>
              <Text bold>{selected.title}</Text>
              <Text tone="text.secondary">{selected.summary}</Text>
              {selected.id === FOUNDATION_ID ? (
                <FoundationPage />
              ) : (
                <ThemeProvider theme={state.theme} colorEnabled={state.colorEnabled}>
                  <TerminalProvider columns={previewWidth - PANEL_CHROME}>
                    <Box width={previewWidth} flexDirection="column">
                      <Panel title="Prévia" tone={state.focus === "preview" ? "accent" : "border"}>
                        <AddonErrorBoundary addonId="showcase" onError={onBoundaryError}>
                          {Demo === undefined ? (
                            <Text>Sem prévia para este componente.</Text>
                          ) : (
                            <Demo
                              focused={state.focus === "preview"}
                              {...(tickMs === undefined ? {} : { tickMs })}
                            />
                          )}
                        </AddonErrorBoundary>
                      </Panel>
                    </Box>
                  </TerminalProvider>
                </ThemeProvider>
              )}
              {selected.props.length > 0 ? (
                <Text tone="text.muted">{`Props: ${selected.props.join(", ")}`}</Text>
              ) : null}
            </Stack>
          )}
        </Box>
      </Row>
      <KeyHintBar
        hints={[
          state.focus === "list"
            ? { key: "↑/↓", label: "mover" }
            : { key: "esc", label: "voltar à lista" },
          { key: "enter", label: "abrir" },
          { key: "t", label: `tema: ${state.theme === "dark" ? "escuro" : "claro"}` },
          { key: "c", label: `cor: ${state.colorEnabled ? "sim" : "não"}` },
          {
            key: "w",
            label: `largura: ${state.width === "auto" ? "auto" : state.width}${clipped ? ` (limitada a ${available})` : ""}`,
          },
          { key: "?", label: "ajuda" },
        ]}
      />
    </Stack>
  );
};

export const View = ({ onExit }: TuiViewProps) => <GalleryScreen onExit={onExit} />;
