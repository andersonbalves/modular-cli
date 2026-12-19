import { renderToString as inkRenderToString } from "ink";
import type { ReactNode } from "react";
import { colorEnabledFor } from "@modular-cli/ui-core";
import { TerminalProvider } from "../providers/TerminalProvider.js";
import { ThemeProvider } from "../providers/ThemeProvider.js";

export interface RenderToStringOptions {
  /**
   * Width of the virtual terminal.
   *
   * @defaultValue `80`
   */
  readonly columns?: number;
  /**
   * Theme name.
   *
   * @defaultValue `"dark"`
   */
  readonly theme?: string;
  /** Overrides the `NO_COLOR` decision. */
  readonly colorEnabled?: boolean;
  /** Environment to read `NO_COLOR` from. Default `process.env`. */
  readonly env?: Readonly<Record<string, string | undefined>>;
}

/**
 * Renders once to text, for headless output and tests (REQ-TUI-07). No terminal listeners and no
 * running Ink instance are left behind. Honors `NO_COLOR` (REQ-TUI-03).
 */
export const renderToString = (tree: ReactNode, options: RenderToStringOptions = {}): string => {
  const columns = options.columns ?? 80;
  const colorEnabled =
    options.colorEnabled ?? colorEnabledFor((options.env ?? process.env)["NO_COLOR"], undefined);
  return inkRenderToString(
    <ThemeProvider
      colorEnabled={colorEnabled}
      {...(options.theme === undefined ? {} : { theme: options.theme })}
    >
      <TerminalProvider columns={columns}>{tree}</TerminalProvider>
    </ThemeProvider>,
    { columns },
  );
};
