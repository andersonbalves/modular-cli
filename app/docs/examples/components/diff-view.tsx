import type { TuiViewProps } from "@modular-cli/sdk";
import { DiffView } from "@modular-cli/tui-components";

export const View = (_props: TuiViewProps) => (
  <DiffView path="src/valores.ts" oldText={"const b = 2;\n"} newText={"const b = 20;\n"} />
);
