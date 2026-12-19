import {
  exitCodeOf,
  type AddonContext,
  type CliError,
  type CommandInput,
  type TuiView,
  type TuiViewProps,
} from "@modular-cli/sdk";
import { Box, render, useWindowSize } from "ink";
import { createElement, type ComponentType, type ReactNode } from "react";
import { frameHeader } from "../../domain/frame/frame-header.js";
import type { KeyConflict } from "../../domain/keymap/resolve-bindings.js";
import { colorEnabledFor } from "@modular-cli/ui-core";
import { Text } from "../data-display/data-display.js";
import { AddonErrorBoundary } from "../boundary/AddonErrorBoundary.js";
import { KeymapProvider } from "../providers/KeymapProvider.js";
import { TerminalProvider } from "../providers/TerminalProvider.js";
import { ThemeProvider } from "../providers/ThemeProvider.js";

export interface MountTuiOptions {
  /** Id of the Addon that owns the view; used for key conflicts and errors. */
  readonly addonId: string;
  /** The Addon view component to render. */
  readonly view: TuiView;
  /** Parsed arguments and options of the command, passed to the view. */
  readonly input: CommandInput;
  /** The Addon context (config, logger, session...) passed to the view. */
  readonly context: AddonContext;
  /**
   * Path of the command being run, shown in the Host frame's header (REQ-TUI-19).
   *
   * @defaultValue `[addonId]`
   */
  readonly commandPath?: readonly string[];
  /** Theme name. Default: the CLI setting from `context.config`. */
  readonly theme?: string;
  /**
   * Stream Ink renders to.
   *
   * @defaultValue `process.stdout`
   */
  readonly stdout?: NodeJS.WriteStream;
  /**
   * Stream Ink reads keys from.
   *
   * @defaultValue `process.stdin`
   */
  readonly stdin?: NodeJS.ReadStream;
  /** Environment to read `NO_COLOR` from. Default `process.env`. */
  readonly env?: Readonly<Record<string, string | undefined>>;
  /**
   * Draws the view on the terminal's alternate screen and restores the previous content when it ends
   * (REQ-TUI-16). Ignored outside an interactive terminal.
   *
   * @defaultValue `false`
   */
  readonly fullScreen?: boolean;
  /** An addon asked for a reserved key (the engine logs it in development). */
  readonly onConflict?: (conflict: KeyConflict) => void;
  /** The view threw while rendering: `INTERNAL/UNEXPECTED_FAILURE`. */
  readonly onError?: (error: CliError) => void;
}

/** Rows the Host frame's header takes; the footer takes none while it is empty (REQ-TUI-19/20). */
const FRAME_ROWS = 1;

/** The Host's header above the view; full screen it fills the terminal so the view ends on the last row. */
const HostFrame = ({
  header,
  fullScreen,
  children,
}: {
  readonly header: (columns: number) => string;
  readonly fullScreen: boolean;
  readonly children: ReactNode;
}) => {
  const { rows, columns } = useWindowSize();
  return (
    <Box flexDirection="column" {...(fullScreen ? { height: rows } : {})}>
      <Text tone="text.secondary">{header(columns)}</Text>
      <Box flexDirection="column" flexGrow={1}>
        {children}
      </Box>
    </Box>
  );
};

/**
 * Renders an addon view with the host's single `react`/`ink` and resolves with its exit code when it
 * calls `onExit` (REQ-TUI-07). `ctrl+c` resolves 130 and a render error resolves 1; the terminal is
 * restored in every case. This is the package's only shell: it reads `NO_COLOR` and the color depth
 * once and passes the result down as data.
 */
export const mountTui = async (options: MountTuiOptions): Promise<number> => {
  const stdout = options.stdout ?? process.stdout;
  const colorEnabled = colorEnabledFor(
    (options.env ?? process.env)["NO_COLOR"],
    typeof stdout.getColorDepth === "function" ? stdout.getColorDepth() : undefined,
  );
  let exitCode = 0;
  let finished = false;
  let unmount = (): void => undefined;
  const finish = (code: number): void => {
    if (finished) return;
    finished = true;
    exitCode = code;
    unmount();
  };

  const props: TuiViewProps = { input: options.input, context: options.context, onExit: finish };
  const element = (
    <ThemeProvider
      theme={options.theme ?? options.context.config.getCliSettings().theme}
      colorEnabled={colorEnabled}
    >
      <KeymapProvider
        addonId={options.addonId}
        {...(options.onConflict === undefined ? {} : { onConflict: options.onConflict })}
        onCancel={(error) => finish(exitCodeOf(error))}
      >
        <HostFrame
          fullScreen={options.fullScreen === true}
          header={(columns) =>
            frameHeader(options.addonId, options.commandPath ?? [options.addonId], columns)
          }
        >
          <AddonErrorBoundary
            addonId={options.addonId}
            onError={(error) => {
              options.onError?.(error);
              finish(exitCodeOf(error));
            }}
          >
            <TerminalProvider fullScreen={options.fullScreen === true} reservedRows={FRAME_ROWS}>
              {createElement(options.view as ComponentType<TuiViewProps>, props)}
            </TerminalProvider>
          </AddonErrorBoundary>
        </HostFrame>
      </KeymapProvider>
    </ThemeProvider>
  );

  const instance = render(element, {
    stdout,
    ...(options.stdin === undefined ? {} : { stdin: options.stdin }),
    exitOnCtrlC: false,
    patchConsole: false,
    alternateScreen: options.fullScreen === true,
  });
  unmount = () => instance.unmount();
  // A view may exit while it is still mounting, before `unmount` could be wired.
  if (finished) unmount();
  await instance.waitUntilExit();
  return exitCode;
};
