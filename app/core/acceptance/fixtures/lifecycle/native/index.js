export default {
  id: "native-fx",
  name: "Native Fixture",
  version: "1.0.0",
  apiVersion: 1,
  description: "Official addon with allowlisted install script",
  commandPrefix: "natfx",
  commands: [
    {
      path: ["natfx", "ping"],
      summary: "Ping",
      loadHeadless: async () => ({
        execute: () => ({
          isOk: () => true,
          isErr: () => false,
          value: { data: { ok: true }, blocks: [{ kind: "text", text: "native-pong" }] },
        }),
      }),
    },
  ],
};
