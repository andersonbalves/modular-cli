import { truncate } from "../layout/column-widths.js";
import type { ThemeToken } from "../theme/tokens.js";
import { SPINNER_FRAMES } from "./status-kinds.js";

export const TASK_STATUSES = ["pending", "running", "done", "failed", "skipped"] as const;

export type TaskStatus = (typeof TASK_STATUSES)[number];

export interface TaskStatusKind {
  readonly token: ThemeToken;
  /** For `running` this is the first spinner frame; `taskLine` animates it. */
  readonly symbol: string;
  readonly label: string;
}

/** Each status has its own symbol and label, so a task list reads the same without color (REQ-TUI-09). */
export const TASK_STATUS_KINDS: Readonly<Record<TaskStatus, TaskStatusKind>> = {
  pending: { token: "text.muted", symbol: "○", label: "Pendente" },
  running: { token: "accent", symbol: SPINNER_FRAMES[0], label: "Em andamento" },
  done: { token: "status.success", symbol: "✔", label: "Concluída" },
  failed: { token: "status.error", symbol: "✖", label: "Falhou" },
  skipped: { token: "text.secondary", symbol: "⊘", label: "Ignorada" },
};

/** The symbol of a status at a frame of the animation. */
export const taskSymbol = (status: TaskStatus, frame = 0): string =>
  status === "running"
    ? (SPINNER_FRAMES[Math.abs(Math.trunc(frame)) % SPINNER_FRAMES.length] ?? SPINNER_FRAMES[0])
    : TASK_STATUS_KINDS[status].symbol;

/** One task line, at most `width` characters, the text cut with an ellipsis when it does not fit. */
export const taskLine = (status: TaskStatus, text: string, width: number, frame = 0): string => {
  const room = Math.floor(width) - 2;
  const symbol = taskSymbol(status, frame);
  if (!(width >= 1)) return "";
  return room < 1 ? symbol : `${symbol} ${truncate(text, room)}`;
};
