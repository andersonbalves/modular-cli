/** PT-BR status lines of the supervisor, written to stderr only (REQ-WATCH-01). Pure texts. */

export const restartLine = (changedPath: string): string =>
  `↻ Alteração em ${changedPath}. Reiniciando o comando...`;

export const exitSummaryLine = (code: number): string =>
  `Comando finalizou com código ${code}. Aguardando alterações...`;

export const waitingLine = (): string => "Aguardando alterações...";

export const startLine = (roots: readonly string[]): string =>
  `Observando ${roots.length} ${roots.length === 1 ? "local" : "locais"}. Ctrl+C encerra.`;

export const pollingWarningLine = (cause: string, intervalMs: number): string =>
  `⚠ Não foi possível observar eventos do sistema de arquivos (${cause}). Verificando a cada ${intervalMs} ms.`;
