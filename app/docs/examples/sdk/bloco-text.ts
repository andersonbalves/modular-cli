import { ok, type HeadlessModule } from "@modular-cli/sdk";

export const exemplo: HeadlessModule = {
  execute: () =>
    ok({
      data: {},
      blocks: [
        { kind: "text", text: "Texto em tom primário.", tone: "primary" },
        { kind: "text", text: "Texto em tom secundário.", tone: "secondary" },
        { kind: "text", text: "Texto em tom discreto.", tone: "muted" },
      ],
    }),
};
