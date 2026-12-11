import type { ThemeToken, TokenStyle } from "./tokens.js";

export type Palette = Readonly<Record<ThemeToken, TokenStyle & { readonly color: string }>>;

const dark: Palette = {
  "text.primary": { color: "white" },
  "text.secondary": { color: "gray" },
  "text.muted": { color: "gray", dimColor: true },
  "status.success": { color: "greenBright" },
  "status.error": { color: "redBright", bold: true },
  "status.warning": { color: "yellowBright" },
  "status.info": { color: "cyanBright" },
  accent: { color: "magentaBright", bold: true },
  border: { color: "gray" },
  selection: { color: "cyanBright", bold: true },
};

const light: Palette = {
  "text.primary": { color: "black" },
  "text.secondary": { color: "blackBright" },
  "text.muted": { color: "blackBright", dimColor: true },
  "status.success": { color: "green" },
  "status.error": { color: "red", bold: true },
  "status.warning": { color: "yellow" },
  "status.info": { color: "blue" },
  accent: { color: "magenta", bold: true },
  border: { color: "blackBright" },
  selection: { color: "blue", bold: true },
};

/** Built-in palettes by theme name. */
export const PALETTES = { dark, light } as const;

export type ThemeName = keyof typeof PALETTES;

export const DEFAULT_THEME: ThemeName = "dark";

export const THEME_NAMES = Object.keys(PALETTES) as readonly ThemeName[];
