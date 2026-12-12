import type { TuiViewProps } from "@modular-cli/sdk";
import { KeyHintBar, Panel, Stack, Text } from "@modular-cli/tui-components";
import { useInput } from "ink";
import { BUILTIN_SKILLS } from "../domain/skills.js";

export const View = ({ onExit }: TuiViewProps) => {
  useInput((ch, key) => {
    if (key.escape || ch === "q" || (key.ctrl && ch === "c")) {
      onExit(0);
    }
  });

  return (
    <Stack>
      <Panel title="Skills disponíveis">
        {BUILTIN_SKILLS.map((skill) => (
          <Text key={skill.id}>{`${skill.id} — ${skill.summary}`}</Text>
        ))}
      </Panel>
      <KeyHintBar hints={[{ key: "q/esc", label: "sair" }]} />
    </Stack>
  );
};
