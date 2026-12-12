import { ThemeProvider, colorEnabledFor } from "@modular-cli/tui-components";
import { render } from "ink";
import type { GroupSelectorRequest } from "../../domain/group-selector.js";
import { GroupSelector, type SelectorResult } from "../group-selector/GroupSelector.js";
import { optionalStdin, stdinForRun } from "../stdin.js";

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
