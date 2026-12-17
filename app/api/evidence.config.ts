/** Reviewed test evidence of this project (REQ-GATE-13). See `scripts/evidence.ts`. */
import type { EvidenceConfig } from "./scripts/evidence.ts";

// Report mode: enforcement starts only in reviewed scopes (`enforced`); `[]` is the rollback.
export const evidenceConfig: EvidenceConfig = {
  enforced: ["packages/sdk/src/", "packages/tui-components/src/"],
  exempt: {},
  // Twins still to be written (ADR 0015).
  baseline: [],
};
