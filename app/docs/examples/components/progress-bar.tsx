import { ProgressBar } from "@modular-cli/tui-components";

export const Download = ({ baixados, total }: { baixados: number; total: number }) => (
  <ProgressBar label="Baixando" value={baixados} total={total} />
);
