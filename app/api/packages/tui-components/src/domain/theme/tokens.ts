/** Semantic color tokens: components never hard-code colors (REQ-TUI-02). */
export const THEME_TOKENS = [
  "text.primary",
  "text.secondary",
  "text.muted",
  "status.success",
  "status.error",
  "status.warning",
  "status.info",
  "accent",
  "border",
  "selection",
] as const;

export type ThemeToken = (typeof THEME_TOKENS)[number];

/** What a component applies to a piece of text. Empty when colors are off (REQ-TUI-03). */
export interface TokenStyle {
  readonly color?: string;
  readonly bold?: boolean;
  readonly dimColor?: boolean;
}
