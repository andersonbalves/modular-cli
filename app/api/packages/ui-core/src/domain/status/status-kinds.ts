import type { ThemeToken } from "../theme/tokens.js";

export const STATUS_LEVELS = ["success", "error", "warning", "info"] as const;

export type StatusLevel = (typeof STATUS_LEVELS)[number];

export interface StatusKind {
  readonly token: ThemeToken;
  readonly symbol: string;
  readonly label: string;
}

/** Symbol and label carry the meaning, so a status reads the same without color (REQ-TUI-03, REQ-PRES-04). */
export const STATUS_KINDS: Readonly<Record<StatusLevel, StatusKind>> = {
  success: { token: "status.success", symbol: "✔", label: "Sucesso" },
  error: { token: "status.error", symbol: "✖", label: "Erro" },
  warning: { token: "status.warning", symbol: "▲", label: "Aviso" },
  info: { token: "status.info", symbol: "ℹ", label: "Info" },
};

/** The plain text of a status, equal in the TUI and in headless output (REQ-VIS-03). */
export const statusLine = (level: StatusLevel, text: string): string => {
  const { symbol, label } = STATUS_KINDS[level];
  return `${symbol} ${label}: ${text}`.trimEnd();
};

export const SPINNER_FRAMES = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"] as const;

export const SPINNER_INTERVAL_MS = 80;
