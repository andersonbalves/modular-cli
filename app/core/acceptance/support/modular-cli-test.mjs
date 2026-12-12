// Test-only entry of the acceptance harness (design D10). It runs the same CLI as `bin.ts`
// (`runProcess`) with a fixture policy instead of the embedded one. It is never published.
import {
  createEmbeddedPolicySource,
  embeddedPolicy,
  runProcess,
} from "../../packages/cli/dist/index.js";

const fixture = (name, ceiling) => ({
  packageName: `@modular-cli/fixture-${name}`,
  label: name,
  category: "fixture",
  summary: `Addon de fixture ${name}`,
  builtin: false,
  ceiling,
  installScripts: [],
});

const fixturePolicy = {
  ...embeddedPolicy,
  catalog: [
    fixture("valid", { auth: false, env: [] }),
    fixture("tui", { auth: false, env: [] }),
    fixture("future", { auth: false, env: [] }),
    fixture("envy", { auth: false, env: ["HOME"] }),
    fixture("reactown", { auth: false, env: [] }),
  ],
  // `throws` is deliberately left out of the catalog: it is a community addon.
  trustedRegistries: ["localhost:4873"],
};

await runProcess({ policySource: createEmbeddedPolicySource(fixturePolicy) });
