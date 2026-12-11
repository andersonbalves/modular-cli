/**
 * ANSI color: SGR 30-38, 40-48, 90-97 and 100-107. Bold and dim are emphasis, not color, and are
 * allowed under NO_COLOR.
 */
// oxlint-disable-next-line no-control-regex
export const ANSI_COLOR = /\u001B\[(?:3[0-8]|4[0-8]|9[0-7]|10[0-7])[;m]/;
