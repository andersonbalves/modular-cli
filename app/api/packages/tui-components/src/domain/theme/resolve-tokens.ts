import { DEFAULT_THEME, PALETTES, type ThemeName } from "./palettes.js";
import type { ThemeToken, TokenStyle } from "./tokens.js";

export const isThemeName = (name: string): name is ThemeName => Object.hasOwn(PALETTES, name);

/** An unknown theme name falls back to `dark` (REQ-TUI-02). */
export const resolveThemeName = (name: string): ThemeName =>
  isThemeName(name) ? name : DEFAULT_THEME;

/**
 * The style of a token in a theme. With colors off the style is empty: status stays distinguishable by
 * text or symbol, never by color (REQ-TUI-03).
 */
export const resolveToken = (theme: string, token: ThemeToken, colorEnabled: boolean): TokenStyle =>
  colorEnabled ? PALETTES[resolveThemeName(theme)][token] : {};

/**
 * `NO_COLOR` (https://no-color.org): set and not empty. Pure: the caller reads the environment.
 */
export const colorEnabledFor = (
  noColor: string | undefined,
  colorDepth: number | undefined,
): boolean =>
  (noColor === undefined || noColor === "") && (colorDepth === undefined || colorDepth > 1);
