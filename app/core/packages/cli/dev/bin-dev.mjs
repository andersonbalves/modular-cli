// Development-only policy: this entry is excluded from the published package.
import { fileURLToPath } from "node:url";
import { createEmbeddedPolicySource, embeddedPolicy, runProcess } from "../dist/index.js";
import { linkedPackageRoots, watchRoots } from "./link-roots.mjs";

// The repository root, where `task dev:link` keeps its state; the variable lets tests use a throwaway one.
const repoRoot =
  process.env["MODULAR_CLI_DEV_REPO_ROOT"] ??
  fileURLToPath(new URL("../../../../../", import.meta.url));

const developmentPolicy = {
  ...embeddedPolicy,
  catalog: [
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
  identity: {
    issuer: "http://localhost:48085/default",
    clientId: "modular-cli",
    scopes: ["openid", "profile"],
    audiences: ["localhost:48086"],
    browser: "headless",
  },
  trustedRegistries: ["localhost:48873"],
};

await runProcess({
  development: true,
  policySource: createEmbeddedPolicySource(developmentPolicy),
  // Under `--watch`: rebuilds of the Host (and of the linked api packages) restart the command.
  extraRoots: watchRoots(repoRoot),
  // Linked packages must use the Host's react, ink and shared packages: one instance (REQ-DEV-12).
  guardedRoots: linkedPackageRoots(repoRoot),
});
