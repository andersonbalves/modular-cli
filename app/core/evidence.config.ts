/** Reviewed test evidence of this project (REQ-GATE-13). See `scripts/evidence.ts`. */
import type { EvidenceConfig } from "./scripts/evidence.ts";

export const evidenceConfig: EvidenceConfig = {
  enforced: ["packages/"],
  exempt: {
    "packages/engine/src/domain/diagnostics/snapshot-fixtures.ts":
      "test data builder, imported only by test files",
    "packages/cli/src/bin.ts": "process entry point, exercised by cli/test/bin.int.test.ts",
    "packages/engine/src/adapters/outbound/telemetry/telemetry-worker-entry.ts":
      "detached worker entry point",
    "packages/engine/src/adapters/outbound/inspection/manifest-inspector-preload.ts":
      "child process preload entry point",
    "packages/engine/src/adapters/outbound/inspection/manifest-inspector-worker.ts":
      "child process entry point",
  },
  // Twins still to be written (ADR 0015).
  baseline: [],
};
