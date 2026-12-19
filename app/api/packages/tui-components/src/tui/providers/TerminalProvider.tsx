import { useWindowSize } from "ink";
import { createContext, useContext, type ReactNode } from "react";

interface Fixed {
  readonly columns?: number;
  readonly rows?: number;
  readonly fullScreen?: boolean;
  readonly reservedRows?: number;
}

const TerminalContext = createContext<Fixed>({});

/**
 * Fixes terminal facts for static rendering and tests; live runs read the size from Ink. `mountTui`
 * sets `fullScreen` for views mounted on the alternate screen. Nested providers keep the outer
 * values they do not set.
 */
export const TerminalProvider = ({
  columns,
  rows,
  fullScreen,
  reservedRows,
  children,
}: {
  /** Fixed width in columns. */
  readonly columns?: number;
  /** Fixed height in rows. */
  readonly rows?: number;
  /** Whether the view is drawn full screen (REQ-TUI-16). */
  readonly fullScreen?: boolean;
  /** Rows the Host frame takes from the terminal; `useScreen().rows` is the rest (REQ-TUI-16). */
  readonly reservedRows?: number;
  readonly children?: ReactNode;
}) => {
  const outer = useContext(TerminalContext);
  const value: Fixed = {
    ...outer,
    ...(columns === undefined ? {} : { columns }),
    ...(rows === undefined ? {} : { rows }),
    ...(fullScreen === undefined ? {} : { fullScreen }),
    ...(reservedRows === undefined ? {} : { reservedRows }),
  };
  return <TerminalContext.Provider value={value}>{children}</TerminalContext.Provider>;
};

export const useTerminalColumns = (): number => {
  const fixed = useContext(TerminalContext).columns;
  const { columns } = useWindowSize();
  return fixed ?? columns;
};

/** What a view knows about its screen: drawn full screen or inline, and the size, following resizes. */
export interface ScreenInfo {
  readonly fullScreen: boolean;
  readonly rows: number;
  readonly columns: number;
}

/** The screen of the current view (REQ-TUI-16); `fullScreen` is `false` unless `mountTui` was asked for it. */
export const useScreen = (): ScreenInfo => {
  const fixed = useContext(TerminalContext);
  const size = useWindowSize();
  return {
    fullScreen: fixed.fullScreen ?? false,
    rows: Math.max(0, (fixed.rows ?? size.rows) - (fixed.reservedRows ?? 0)),
    columns: fixed.columns ?? size.columns,
  };
};
