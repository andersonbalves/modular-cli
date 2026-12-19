import { Box } from "ink";
import type { ReactNode } from "react";
import { Text } from "../data-display/data-display.js";

export interface CollapsibleProps {
  /** One line shown next to the marker. */
  readonly summary: string;
  /** Whether the children show. The view owns the state and flips it with a key of its choice. */
  readonly expanded: boolean;
  /** How many lines the children have; shown while collapsed so people know what is hidden. */
  readonly hiddenLines?: number;
  /** What the summary hides. */
  readonly children?: ReactNode;
}

/** A summary line with an expand marker (`▸` collapsed, `▾` expanded) over its children (REQ-TUI-15). */
export const Collapsible = ({ summary, expanded, hiddenLines, children }: CollapsibleProps) => (
  <Box flexDirection="column">
    <Text tone="text.secondary">
      {expanded ? "▾" : "▸"} {summary}
      {!expanded && hiddenLines !== undefined && hiddenLines > 0 ? ` (+${hiddenLines} linhas)` : ""}
    </Text>
    {expanded ? (
      <Box flexDirection="column" paddingLeft={2}>
        {children}
      </Box>
    ) : null}
  </Box>
);
