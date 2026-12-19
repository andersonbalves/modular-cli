import {
  SPINNER_FRAMES,
  SPINNER_INTERVAL_MS,
  TASK_STATUS_KINDS,
  taskLine,
  type TaskStatus,
} from "@modular-cli/ui-core";
import { Box } from "ink";
import { useEffect, useState } from "react";
import { Text } from "../data-display/data-display.js";
import { useTerminalColumns } from "../providers/TerminalProvider.js";

export interface TaskItem {
  /** What the task does. */
  readonly text: string;
  /** Task state: `pending`, `running` (animated), `done`, `failed` or `skipped`. */
  readonly status: TaskStatus;
}

export interface TaskListProps {
  /** The tasks, in display order. */
  readonly items: readonly TaskItem[];
  /**
   * Width in columns.
   *
   * @defaultValue the terminal width
   */
  readonly width?: number;
}

/**
 * Tasks with a status each: a distinct symbol per status, the running one animated like `Spinner`, and
 * no line wider than the terminal (REQ-TUI-09). The text of each line is `taskLine`, shared with the Host.
 */
export const TaskList = ({ items, width }: TaskListProps) => {
  const terminal = useTerminalColumns();
  const animated = items.some((item) => item.status === "running");
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    if (!animated) return undefined;
    const timer = setInterval(
      () => setFrame((current) => (current + 1) % SPINNER_FRAMES.length),
      SPINNER_INTERVAL_MS,
    );
    return () => clearInterval(timer);
  }, [animated]);
  return (
    <Box flexDirection="column">
      {items.map((item, index) => {
        const line = taskLine(item.status, item.text, width ?? terminal, frame);
        const [symbol = "", ...rest] = [...line];
        return (
          <Box key={index}>
            <Text tone={TASK_STATUS_KINDS[item.status].token}>{symbol}</Text>
            <Text>{rest.join("")}</Text>
          </Box>
        );
      })}
    </Box>
  );
};
