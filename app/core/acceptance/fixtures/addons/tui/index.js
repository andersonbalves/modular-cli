import { ok } from "@modular-cli/sdk";
import { tuiWhenInteractive } from "@modular-cli/sdk";

export default {
  id: "tui",
  name: "TUI",
  version: "1.0.0",
  apiVersion: 1,
  description: "Addon com interface interativa",
  commands: [
    {
      path: ["tui", "mostrar"],
      summary: "Mostra a interface",
      resolveMode: tuiWhenInteractive,
      loadHeadless: async () => ({
        execute: () =>
          ok({
            data: { modo: "headless" },
            blocks: [{ kind: "text", text: "modo headless" }],
          }),
      }),
      loadTui: async () => ({ View: (await import("./view.js")).View }),
    },
  ],
};
