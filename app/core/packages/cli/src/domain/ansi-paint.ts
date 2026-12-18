import { PALETTES, resolveThemeName, type Paint } from "@modular-cli/ui-core";

const ESC = String.fromCharCode(27);
const RESET = `${ESC}[0m`;

/** SGR foreground codes of the palette color names (the names the palettes share with the TUI). */
const FOREGROUND: Readonly<Record<string, number>> = {
  black: 30,
  red: 31,
  green: 32,
  yellow: 33,
  blue: 34,
  magenta: 35,
  cyan: 36,
  white: 37,
  gray: 90,
  grey: 90,
  blackBright: 90,
  redBright: 91,
  greenBright: 92,
  yellowBright: 93,
  blueBright: 94,
  magentaBright: 95,
  cyanBright: 96,
  whiteBright: 97,
};

const BOLD = 1;
const DIM = 2;

/**
 * The Host's `Paint`: semantic token -> the theme's SGR sequence. Disabled (`NO_COLOR`, no TTY) it
 * writes the text alone, so a status stays identifiable by its symbol and label (REQ-PRES-04).
 */
export const createAnsiPaint =
  (theme: string, enabled: boolean): Paint =>
  ({ text, token, bold }) => {
    if (!enabled) return text;
    const style = token === undefined ? undefined : PALETTES[resolveThemeName(theme)][token];
    const codes = [
      ...(bold === true || style?.bold === true ? [BOLD] : []),
      ...(style?.dimColor === true ? [DIM] : []),
      ...(style === undefined
        ? []
        : [FOREGROUND[style.color]].filter((code) => code !== undefined)),
    ];
    return codes.length === 0 ? text : `${ESC}[${codes.join(";")}m${text}${RESET}`;
  };
