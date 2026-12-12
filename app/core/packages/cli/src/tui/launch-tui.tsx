import type { TuiRunRequest } from "@modular-cli/engine";
import { ThemeProvider, colorEnabledFor, mountTui } from "@modular-cli/tui-components";
import { render } from "ink";
import { PassThrough } from "node:stream";
import type { GroupSelectorRequest } from "../domain/group-selector.js";
import { GroupSelector, type SelectorResult } from "./GroupSelector.js";

// The only door into react/ink for the shell: reached through a dynamic `import()` from `wire.ts`,
// so `--help`, `--version` and headless runs never load it (REQ-CMD-10).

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

const stdinForRun = (): NodeJS.ReadStream | undefined =>
  process.stdin.isTTY === true ? undefined : simulatedStdin();

/** Mounts an addon view with the host's single react/ink and resolves with its exit code (REQ-CMD-08). */
export const launchAddonView = (request: TuiRunRequest): Promise<number> =>
  mountTui({
    addonId: request.addonId,
    view: request.view,
    input: request.input,
    context: request.context,
    theme: request.theme,
    onError: request.onError,
    ...optionalStdin(stdinForRun()),
  });

const optionalStdin = (stdin: NodeJS.ReadStream | undefined) =>
  stdin === undefined ? {} : { stdin };

/** Opens the selector; a chosen command runs through the normal flow once the selector is gone. */
export const launchGroupSelector = async (request: GroupSelectorRequest): Promise<number> => {
  const colorEnabled = colorEnabledFor(
    process.env["NO_COLOR"],
    typeof process.stdout.getColorDepth === "function" ? process.stdout.getColorDepth() : undefined,
  );
  const chosen: { value: SelectorResult } = { value: { kind: "exit", exitCode: 0 } };
  const handle: { instance?: ReturnType<typeof render> } = {};
  let done = false;
  const finish = (value: SelectorResult): void => {
    if (done) return;
    done = true;
    chosen.value = value;
    handle.instance?.unmount();
  };
  const instance = render(
    <ThemeProvider theme={request.theme} colorEnabled={colorEnabled}>
      <GroupSelector tree={request.tree} initialPath={request.path} onDone={finish} />
    </ThemeProvider>,
    { exitOnCtrlC: false, patchConsole: false, ...optionalStdin(stdinForRun()) },
  );
  handle.instance = instance;
  if (done) instance.unmount();
  await instance.waitUntilExit();
  const { value } = chosen;
  return value.kind === "run" ? request.runPath(value.path) : value.exitCode;
};
