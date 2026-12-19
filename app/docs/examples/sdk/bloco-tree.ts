import { ok, type HeadlessModule } from "@modular-cli/sdk";

export const exemplo: HeadlessModule = {
  execute: () =>
    ok({
      data: {},
      blocks: [
        {
          kind: "tree",
          nodes: [
            {
              label: "app",
              children: [
                { label: "api", children: [{ label: "sdk" }, { label: "tui-components" }] },
                { label: "core" },
              ],
            },
            { label: "docs" },
          ],
        },
      ],
    }),
};
