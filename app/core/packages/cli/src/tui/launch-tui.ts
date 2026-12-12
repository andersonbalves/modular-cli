import type { TuiRunRequest } from "@modular-cli/engine";
import type { GroupSelectorRequest } from "../domain/group-selector.js";

// Filled in by task 6.5; loaded only through a dynamic import so `--help`, `--version` and headless
// runs never load react or ink (REQ-CMD-10).
export const launchAddonView = async (_request: TuiRunRequest): Promise<number> => 1;
export const launchGroupSelector = async (_request: GroupSelectorRequest): Promise<number> => 1;
