import { SPINNER_INTERVAL_MS, isDeterminate, progressLine } from "@modular-cli/ui-core";
import { useEffect, useState } from "react";
import { Text } from "../data-display/data-display.js";
import { useTerminalColumns } from "../providers/TerminalProvider.js";

export interface ProgressBarProps {
  /**
   * Progress so far, clamped to `[0, total]`.
   *
   * @defaultValue `0`
   */
  readonly value?: number;
  /** A positive integer. Without it the bar is indeterminate and animates. */
  readonly total?: number;
  /** Text shown before the bar. */
  readonly label?: string;
  /**
   * Width in columns.
   *
   * @defaultValue the terminal width
   */
  readonly width?: number;
}

/**
 * A label, a bar and the percentage, from the same pure `progressLine` the Host uses for headless
 * progress, so both read alike (REQ-TUI-08, REQ-VIS-03). The percentage stays without color.
 */
export const ProgressBar = ({ value = 0, total, label, width }: ProgressBarProps) => {
  const terminal = useTerminalColumns();
  const indeterminate = !isDeterminate(total);
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    if (!indeterminate) return undefined;
    const timer = setInterval(() => setFrame((current) => current + 1), SPINNER_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [indeterminate]);
  return (
    <Text tone="accent">{progressLine({ value, total, label }, width ?? terminal, frame)}</Text>
  );
};
