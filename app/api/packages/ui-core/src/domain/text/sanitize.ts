/* oxlint-disable no-control-regex -- matching terminal control characters is the purpose of this file */
// String-type sequences (OSC, DCS, SOS, PM, APC) run to BEL or ST; an unterminated one runs to the end.
const STRING_SEQUENCE =
  /(?:\u001b[\]PX^_]|[\u0090\u0098\u009d\u009e\u009f])[^]*?(?:\u0007|\u001b\\|\u009c|$)/gu;
const CSI_SEQUENCE = /(?:\u001b\[|\u009b)[\u0030-\u003f]*[\u0020-\u002f]*[\u0040-\u007e]?/gu;
const SHORT_ESCAPE = /\u001b[\u0020-\u007e]?/gu;
// Every C0 control except tab (09) and newline (0A), DEL and the C1 range.
const CONTROL = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/gu;

const pass = (text: string): string =>
  text
    .replace(STRING_SEQUENCE, "")
    .replace(CSI_SEQUENCE, "")
    .replace(SHORT_ESCAPE, "")
    .replace(CONTROL, "");

/**
 * Removes terminal control characters and escape sequences from text an Addon supplied (REQ-PRES-05).
 * Newline and tab stay. Removal can join the pieces around it into a new sequence, so it repeats until
 * the text stops changing; each pass shortens it, so the loop ends, and the result is a fixed point
 * (idempotent) with no ESC and no forbidden control.
 */
export const sanitize = (text: string): string => {
  let current = text;
  for (;;) {
    const next = pass(current);
    if (next === current) return current;
    current = next;
  }
};
