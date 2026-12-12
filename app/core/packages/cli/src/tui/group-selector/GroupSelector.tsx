import {
  KeyHintBar,
  KeymapProvider,
  Panel,
  SelectList,
  Stack,
  Text,
} from "@modular-cli/tui-components";
import { useState } from "react";
import {
  parentPath,
  selectorItems,
  type GroupSelectorRequest,
} from "../../domain/group-selector.js";

export type SelectorResult =
  | { readonly kind: "run"; readonly path: readonly string[] }
  | { readonly kind: "exit"; readonly exitCode: number };

export interface GroupSelectorProps {
  readonly tree: GroupSelectorRequest["tree"];
  readonly initialPath: readonly string[];
  readonly onDone: (result: SelectorResult) => void;
}

const CTRL_C = 130;

/** Root shell and group selector (REQ-CMD-04): lists the groups and commands at a level. */
export const GroupSelector = ({ tree, initialPath, onDone }: GroupSelectorProps) => {
  const [path, setPath] = useState<readonly string[]>(initialPath);
  const items = selectorItems(tree, path);
  const title = path.length === 0 ? "modular-cli" : `modular-cli › ${path.join(" › ")}`;

  const back = () => {
    const parent = parentPath(path);
    if (parent === undefined) onDone({ kind: "exit", exitCode: 0 });
    else setPath(parent);
  };

  return (
    <KeymapProvider
      addonId="modular-cli"
      onBack={back}
      onCancel={() => onDone({ kind: "exit", exitCode: CTRL_C })}
    >
      <Stack>
        <Panel title={title}>
          {items.length === 0 ? (
            <Text tone="text.muted">Nada para mostrar aqui.</Text>
          ) : (
            <SelectList
              key={path.join("/")}
              items={items.map((item) => ({ label: item.label, value: item, hint: item.hint }))}
              onSelect={(item) =>
                item.kind === "group"
                  ? setPath(item.path)
                  : onDone({ kind: "run", path: item.path })
              }
            />
          )}
        </Panel>
        <KeyHintBar
          hints={[
            { key: "↑↓", label: "navegar" },
            { key: "enter", label: "abrir" },
            { key: "esc", label: path.length === 0 ? "sair" : "voltar" },
            { key: "ctrl+c", label: "cancelar" },
          ]}
        />
      </Stack>
    </KeymapProvider>
  );
};
