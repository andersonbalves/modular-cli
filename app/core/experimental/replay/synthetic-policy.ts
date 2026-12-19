/** The policy every replay runs under. Synthetic on purpose: the embedded policy is not an input. */
export const syntheticPolicy = {
  identity: {
    issuer: "https://idp.synthetic.invalid",
    clientId: "replay",
    scopes: ["openid"],
    audiences: ["api.synthetic.invalid"],
    browser: "headless" as const,
  },
  telemetry: {
    endpoint: "https://otel.synthetic.invalid",
    propagationTargets: [],
    outboxMaxBytes: 1,
    sampleRate: 0,
    auditAlwaysOn: false,
  },
  modules: [],
  catalog: [],
  trustedRegistries: ["registry.synthetic.invalid"],
  allowAddonInstall: true,
  allowCommunityAddons: true,
  communityCeiling: { auth: false, env: ["*"], spawn: ["*"] },
};
