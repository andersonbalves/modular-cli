import { ok } from "@modular-cli/sdk";
import type { decideConsent } from "../../src/domain/install/decide-consent.js";
import { createPreparedSystem, OWNERS, type PreparedSystem } from "./prepared-system.js";

/** Planted faults that prove the generators reach a violation (REQ-GATE-15). */

/** Forgets the ceiling. */
export const consentIgnoringCeiling: typeof decideConsent = (input) =>
  ok({
    env: (input.declared.env ?? []).filter((name) => input.grantEnv.includes(name)),
    spawn: [],
  });

/** A foreign abort is served by the handle's owner instead of being refused. */
export const systemWithForeignAbort = async (): Promise<PreparedSystem> => {
  const real = await createPreparedSystem();
  return {
    ...real,
    abort: async (requester, index) => {
      for (const owner of OWNERS) {
        const result = await real.port(owner).abort(real.handles[index]!);
        if (result.isOk()) return result;
      }
      return real.abort(requester, index);
    },
  };
};
