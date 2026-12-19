import type { TuiViewProps } from "@modular-cli/sdk";
import { Markdown } from "@modular-cli/tui-components";

export const View = (_props: TuiViewProps) => (
  <Markdown>{"# Resultado\n\nTudo **certo**, veja `README.md`."}</Markdown>
);
