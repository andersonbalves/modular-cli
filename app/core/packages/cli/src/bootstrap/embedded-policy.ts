import { ok } from "@modular-cli/sdk";
import type { PolicySourcePort } from "@modular-cli/engine";

/**
 * The addon policy compiled into the release (ADR 0009). Nothing in the CLI home, no environment
 * variable and no flag can change it. The catalog stays empty until `addon-lifecycle` publishes
 * official addons; community addons get at most `env` (never `auth`), and only with a user grant.
 */
export const embeddedPolicy = {
  identity: {
    issuer: "http://localhost:48085/default",
    clientId: "modular-cli",
    scopes: ["openid", "profile"],
    audiences: ["localhost:48086"],
    browser: "open",
  },
  telemetry: {
    endpoint: "http://localhost:44318",
    propagationTargets: ["localhost:48086"],
    outboxMaxBytes: 5_242_880,
    sampleRate: 1,
    auditAlwaysOn: true,
  },
  modules: [
    { packageName: "@modular-cli/auth-manager", ceiling: { auth: false, env: [], spawn: [] } },
    { packageName: "@modular-cli/addon-manager", ceiling: { auth: false, env: [], spawn: [] } },
    { packageName: "@modular-cli/config-manager", ceiling: { auth: false, env: [], spawn: [] } },
    { packageName: "@modular-cli/self-manager", ceiling: { auth: false, env: [], spawn: [] } },
  ],
  catalog: [],
  trustedRegistries: [],
  allowAddonInstall: true,
  allowCommunityAddons: true,
  communityCeiling: { auth: false, env: ["*"], spawn: ["*"] },
} as const;

/** The embedded adapter of the policy source port. */
export const createEmbeddedPolicySource = (policy: unknown = embeddedPolicy): PolicySourcePort => ({
  load: () => ok(policy),
});
