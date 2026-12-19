import type { Policy } from "./policy.js";

/** Policy used by unit tests: one module, one built-in addon, two official addons. */
export const testPolicy: Policy = {
  identity: {
    issuer: "http://localhost:48085/default",
    clientId: "modular-cli",
    scopes: ["openid", "profile"],
    audiences: ["localhost:48086"],
    browser: "headless",
  },
  telemetry: {
    endpoint: "http://localhost:44318",
    propagationTargets: ["localhost:48086"],
    outboxMaxBytes: 5_242_880,
    sampleRate: 1,
    auditAlwaysOn: true,
  },
  modules: [
    {
      packageName: "@modular-cli/addon-manager",
      ceiling: { auth: false, env: ["HOME"], spawn: [] },
    },
  ],
  catalog: [
    {
      packageName: "@modular-cli/addon-skills",
      label: "Skills",
      category: "dev",
      summary: "Skills",
      builtin: true,
      ceiling: { auth: false, env: [], spawn: [] },
      installScripts: [],
    },
    {
      packageName: "@acme/skills",
      label: "Skills",
      category: "dev",
      summary: "Skills",
      builtin: false,
      ceiling: { auth: true, env: ["A"], spawn: [] },
      installScripts: ["esbuild"],
    },
  ],
  trustedRegistries: ["registry.acme.test", "localhost:48873"],
  allowAddonInstall: true,
  allowCommunityAddons: true,
  communityCeiling: { auth: false, env: ["*"], spawn: ["*"] },
};
