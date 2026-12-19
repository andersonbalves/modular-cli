// Test-only entry of the acceptance harness (design D10). It runs the same CLI as `bin.ts`
// (`runProcess`) with a fixture policy instead of the embedded one. It is never published.
import {
  createEmbeddedPolicySource,
  embeddedPolicy,
  runProcess,
} from "../../packages/cli/dist/index.js";

const fixture = (name, ceiling, installScripts = []) => ({
  packageName: `@modular-cli/fixture-${name}`,
  label: name,
  category: "fixture",
  summary: `Addon de fixture ${name}`,
  builtin: false,
  ceiling,
  installScripts,
});

const fixturePolicy = {
  ...embeddedPolicy,
  catalog: [
    fixture("valid", { auth: false, env: [], spawn: [] }),
    fixture("tui", { auth: false, env: [], spawn: [] }),
    fixture("future", { auth: false, env: [], spawn: [] }),
    fixture("envy", { auth: false, env: ["HOME"], spawn: [] }),
    fixture("telemetria", { auth: false, env: [], spawn: [] }),
    fixture("reactown", { auth: false, env: [], spawn: [] }),
    fixture("native", { auth: false, env: [], spawn: [] }, ["@modular-cli/fixture-native"]),
    fixture("sessoes", { auth: true, env: [], spawn: [] }),
    {
      packageName: "@modular-cli/addon-skills",
      label: "Skills",
      category: "development",
      summary: "Gerenciamento de skills",
      builtin: false,
      ceiling: { auth: false, env: [], spawn: [] },
      installScripts: [],
    },
    {
      packageName: "@modular-cli/addon-showcase",
      label: "Showcase",
      category: "development",
      summary: "Vitrine de componentes, blocos e ui",
      builtin: false,
      ceiling: { auth: false, env: [], spawn: [] },
      installScripts: [],
    },
    {
      packageName: "@modular-cli/addon-devin",
      label: "Devin",
      category: "development",
      summary: "Sessões Devin",
      builtin: false,
      ceiling: { auth: true, env: [], spawn: ["devin"] },
      installScripts: [],
    },
  ],
  // `throws` and `postinstall` are deliberately left out of the catalog: community addons.
  identity: {
    issuer: process.env["ACCEPTANCE_IDENTITY_ISSUER"] ?? "http://localhost:48085/default",
    clientId: "modular-cli",
    scopes: ["openid", "profile"],
    audiences: ["localhost:48086"],
    browser: "headless",
  },
  trustedRegistries: ["localhost:48873"],
};

await runProcess({ development: true, policySource: createEmbeddedPolicySource(fixturePolicy) });
