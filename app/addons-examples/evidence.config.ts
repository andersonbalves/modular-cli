/** Reviewed test evidence of this project (REQ-GATE-13). See `scripts/evidence.ts`. */
import type { EvidenceConfig } from "./scripts/evidence.ts";

// Report mode: enforcement starts only in reviewed scopes (`enforced`); `[]` is the rollback.
export const evidenceConfig: EvidenceConfig = {
  enforced: [],
  groups: [
    {
      test: "packages/hello/src/index.test.ts",
      reason: "addon behaviour suite",
      covers: ["packages/hello/src/adapters/inbound/hello.handlers.ts"],
    },
    {
      test: "packages/skills/src/index.test.ts",
      reason: "addon behaviour suite",
      covers: [
        "packages/skills/src/adapters/inbound/skills.handlers.ts",
        "packages/skills/src/domain/skills.ts",
      ],
    },
    {
      test: "packages/devin/src/index.test.ts",
      reason: "addon behaviour suite",
      covers: [
        "packages/devin/src/adapters/inbound/devin.handlers.ts",
        "packages/devin/src/domain/sessions.ts",
      ],
    },
  ],
  exempt: {},
  baseline: [],
};
