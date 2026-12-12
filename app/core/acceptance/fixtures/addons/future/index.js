export default {
  id: "future",
  name: "Future",
  version: "1.0.0",
  apiVersion: 2,
  description: "Addon de uma versão futura da API",
  commands: [
    {
      path: ["future", "run"],
      summary: "Nunca roda",
      loadHeadless: async () => ({ execute: () => undefined }),
    },
  ],
};
