import { tuiWhenInteractive } from "@modular-cli/sdk";

export default {
  id: "reactown",
  name: "React Own",
  version: "1.0.0",
  apiVersion: 1,
  description: "Addon que traz o próprio react",
  commands: [
    {
      path: ["reactown", "mostrar"],
      summary: "Mostra uma view com hooks",
      resolveMode: tuiWhenInteractive,
      loadHeadless: async () => ({
        execute: () => ({ isOk: () => true, isErr: () => false, value: { data: null } }),
      }),
      loadTui: async () => ({ View: (await import("./view.js")).View }),
    },
  ],
};
