// Development-only policy: this entry is excluded from the published package.
import { createEmbeddedPolicySource, embeddedPolicy, runProcess } from "../dist/index.js";

const developmentPolicy = {
  ...embeddedPolicy,
  catalog: [
    {
      packageName: "@modular-cli/addon-skills",
      label: "Skills",
      category: "development",
      summary: "Gerenciamento de skills",
      builtin: false,
      ceiling: { auth: false, env: [] },
      installScripts: [],
    },
    {
      packageName: "@modular-cli/addon-devin",
      label: "Devin",
      category: "development",
      summary: "Sessões Devin",
      builtin: false,
      ceiling: { auth: true, env: [] },
      installScripts: [],
    },
  ],
  identity: {
    issuer: "http://localhost:58085/default",
    clientId: "modular-cli",
    scopes: ["openid", "profile"],
    audiences: ["localhost:58086"],
    browser: "headless",
  },
  trustedRegistries: ["localhost:58873"],
};

await runProcess({
  development: true,
  policySource: createEmbeddedPolicySource(developmentPolicy),
});
