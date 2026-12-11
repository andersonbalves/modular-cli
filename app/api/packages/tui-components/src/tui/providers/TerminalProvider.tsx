import { useWindowSize } from "ink";
import { createContext, useContext, type ReactNode } from "react";

const ColumnsContext = createContext<number | undefined>(undefined);

/** Fixes the terminal width for static rendering and tests; live runs read it from Ink. */
export const TerminalProvider = ({
  columns,
  children,
}: {
  readonly columns: number;
  readonly children?: ReactNode;
}) => <ColumnsContext.Provider value={columns}>{children}</ColumnsContext.Provider>;

export const useTerminalColumns = (): number => {
  const fixed = useContext(ColumnsContext);
  const { columns } = useWindowSize();
  return fixed ?? columns;
};
