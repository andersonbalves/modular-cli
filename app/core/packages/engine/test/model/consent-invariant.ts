import fc from "fast-check";
import type { decideConsent } from "../../src/domain/install/decide-consent.js";

/**
 * INV-CONSENT-CEILING (REQ-GATE-15, REQ-INST-07): a community grant is always inside the declared
 * permissions, inside the ceiling and inside what the user granted now or before.
 */
export const consentCeilingProperty = (decide: typeof decideConsent) => {
  const names = fc.array(fc.constantFrom("A", "B", "C"));
  return fc.property(names, names, names, names, (declared, ceiling, previous, granted) => {
    const result = decide({
      packageName: "@community/demo",
      tier: "community",
      declared: { env: declared },
      ceiling: { auth: false, env: ceiling, spawn: [] },
      previous,
      trust: true,
      grantEnv: granted,
    });
    return result
      ._unsafeUnwrap()
      .env.every(
        (name) =>
          declared.includes(name as "A") &&
          ceiling.includes(name as "A") &&
          (granted.includes(name as "A") || previous.includes(name as "A")),
      );
  });
};
