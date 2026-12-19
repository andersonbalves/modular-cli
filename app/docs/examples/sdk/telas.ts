import { defineCommand, tuiWhenInteractive, type TuiView } from "@modular-cli/sdk";

// Uma tela real devolve elementos Ink (veja Componentes TUI); o SDK não depende de React.
const View: TuiView = ({ input, context, onExit }) => {
  context.logger.info("tela aberta", { args: Object.keys(input.args).length });
  onExit(0);
  return null;
};

export const escolher = defineCommand({
  path: ["skills", "pick"],
  summary: "Escolhe uma skill em uma lista",
  resolveMode: tuiWhenInteractive,
  loadTui: async () => ({ View }),
});
