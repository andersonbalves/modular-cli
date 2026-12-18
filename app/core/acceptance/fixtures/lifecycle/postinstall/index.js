export default {
  id: "postinstall-fx",
  name: "Postinstall Fixture",
  version: "1.0.0",
  apiVersion: 1,
  description: "Community addon with postinstall script",
  commandPrefix: "pifx",
  permissions: { env: ["PIFX_TOKEN"] },
  commands: [
    {
      path: ["pifx", "ping"],
      summary: "Ping",
      loadHeadless: async () => ({
        execute: () => ({
          isOk: () => true,
          isErr: () => false,
          value: { data: { ok: true }, blocks: [{ kind: "text", text: "pong" }] },
        }),
      }),
    },
  ],
};
