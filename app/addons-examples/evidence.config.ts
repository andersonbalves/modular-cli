/** Reviewed test evidence of this project (REQ-GATE-13). See `scripts/evidence.ts`. */
import type { EvidenceConfig } from "./scripts/evidence.ts";

// Report mode: enforcement starts only in reviewed scopes (`enforced`); `[]` is the rollback.
export const evidenceConfig: EvidenceConfig = {
  enforced: [],
  // Temporary while suites are renamed to their typed suffix.
  naming: "report",
  exempt: {},
  // Twins still to be written (ADR 0015).
  baseline: [
    "packages/devin/src/adapters/inbound/devin.handlers.ts",
    "packages/devin/src/domain/sessions.ts",
    "packages/hello/src/adapters/inbound/hello.handlers.ts",
    "packages/skills/src/adapters/inbound/skills.handlers.ts",
    "packages/skills/src/domain/skills.ts",
  ],
};
