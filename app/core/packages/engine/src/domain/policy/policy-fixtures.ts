import type { Policy } from "./policy.js";

/** Policy used by unit tests: one module, one built-in addon, two official addons. */
export const testPolicy: Policy = {
  identity: {
    issuer: "http://localhost:58085/default",
    clientId: "modular-cli",
    scopes: ["openid", "profile"],
    audiences: ["localhost:58086"],
    browser: "headless",
  },
  modules: [{ packageName: "@modular-cli/addon-manager", ceiling: { auth: false, env: ["HOME"] } }],
  catalog: [
    {
      packageName: "@modular-cli/addon-skills",
      label: "Skills",
      category: "dev",
      summary: "Skills",
      builtin: true,
      ceiling: { auth: false, env: [] },
      installScripts: [],
    },
    {
      packageName: "@acme/skills",
      label: "Skills",
      category: "dev",
      summary: "Skills",
      builtin: false,
      ceiling: { auth: true, env: ["A"] },
      installScripts: ["esbuild"],
    },
  ],
  trustedRegistries: ["registry.acme.test", "localhost:58873"],
  allowAddonInstall: true,
  allowCommunityAddons: true,
  communityCeiling: { auth: false, env: ["*"] },
};
