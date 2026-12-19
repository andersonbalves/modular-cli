import type { TuiRunRequest } from "@modular-cli/engine";
import { mountTui } from "@modular-cli/tui-components";
import { optionalStdin, stdinForRun } from "../stdin.js";

/** Mounts an addon view with the host's single react/ink and resolves with its exit code (REQ-CMD-08). */
export const launchAddonView = (request: TuiRunRequest): Promise<number> =>
  mountTui({
    addonId: request.addonId,
    commandPath: request.commandPath,
    view: request.view,
    input: request.input,
    context: request.context,
    theme: request.theme,
    fullScreen: request.fullScreen,
    onError: request.onError,
    ...optionalStdin(stdinForRun()),
  });
