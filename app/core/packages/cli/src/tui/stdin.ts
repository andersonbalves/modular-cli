import { PassThrough } from "node:stream";

/**
 * `--simulate-tui` runs the TUI without a terminal (tests, acceptance): Ink needs a stdin that claims
 * raw mode, so a quiet stand-in is used. A real terminal always uses the real stdin.
 */
const simulatedStdin = (): NodeJS.ReadStream =>
  Object.assign(new PassThrough(), {
    isTTY: true,
    setRawMode: () => undefined,
    ref: () => undefined,
    unref: () => undefined,
  }) as unknown as NodeJS.ReadStream;

export const stdinForRun = (): NodeJS.ReadStream | undefined =>
  process.stdin.isTTY === true ? undefined : simulatedStdin();

export const optionalStdin = (stdin: NodeJS.ReadStream | undefined) =>
  stdin === undefined ? {} : { stdin };
