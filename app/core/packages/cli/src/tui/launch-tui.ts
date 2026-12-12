// The only door into react/ink for the shell: reached through a dynamic `import()` from `bootstrap/wire.ts`,
// so `--help`, `--version` and headless runs never load it (REQ-CMD-10).
export { launchAddonView } from "./command-host/launch-addon-view.js";
export { launchGroupSelector } from "./root-shell/launch-root-shell.js";
