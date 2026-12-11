import { createContext, useContext, useMemo, type ReactNode } from "react";
import { DEFAULT_THEME } from "../../domain/theme/palettes.js";
import { resolveToken } from "../../domain/theme/resolve-tokens.js";
import type { ThemeToken, TokenStyle } from "../../domain/theme/tokens.js";

export interface ThemeValue {
  readonly theme: string;
  /** Decided once by the shell (NO_COLOR, color depth) and passed down as data. */
  readonly colorEnabled: boolean;
  readonly style: (token: ThemeToken) => TokenStyle;
}

const DEFAULT_VALUE: ThemeValue = {
  theme: DEFAULT_THEME,
  colorEnabled: true,
  style: (token) => resolveToken(DEFAULT_THEME, token, true),
};

const ThemeContext = createContext<ThemeValue>(DEFAULT_VALUE);

export interface ThemeProviderProps {
  readonly theme?: string;
  readonly colorEnabled?: boolean;
  readonly children?: ReactNode;
}

export const ThemeProvider = ({
  theme = DEFAULT_THEME,
  colorEnabled = true,
  children,
}: ThemeProviderProps) => {
  const value = useMemo<ThemeValue>(
    () => ({ theme, colorEnabled, style: (token) => resolveToken(theme, token, colorEnabled) }),
    [theme, colorEnabled],
  );
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export const useTheme = (): ThemeValue => useContext(ThemeContext);

/** The style of one token in the active theme. */
export const useTokenStyle = (token: ThemeToken): TokenStyle => useTheme().style(token);
