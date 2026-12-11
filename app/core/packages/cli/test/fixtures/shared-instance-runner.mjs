// Child process of the shared-instance integration test (REQ-DISC-09).
// argv: <addon entry file> <guarded root> <hooks: "on" | "off">
import { pathToFileURL } from "node:url";
import { installSharedInstanceHooks } from "@modular-cli/engine";

const [entry, root, hooks] = process.argv.slice(2);
if (hooks === "on")
  installSharedInstanceHooks({ hostParentUrl: import.meta.url, guardedRoots: [root] });

const { createElement } = await import("react");
const { ThemeProvider, renderToString } = await import("@modular-cli/tui-components");
const { default: manifest } = await import(pathToFileURL(entry).href);
const { View } = await manifest.commands[0].loadTui();
const output = renderToString(
  createElement(ThemeProvider, { theme: "light" }, createElement(View, {})),
  { colorEnabled: false },
);
process.stdout.write(output);
