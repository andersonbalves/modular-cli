/** Reviewed test evidence of this project (REQ-GATE-13). See `scripts/evidence.ts`. */
import type { EvidenceConfig } from "./scripts/evidence.ts";

// Report mode: enforcement starts only in reviewed scopes (`enforced`); `[]` is the rollback.
export const evidenceConfig: EvidenceConfig = {
  // Installation pilot.
  enforced: ["packages/engine/src/domain/", "packages/engine/src/application/"],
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
  baseline: [
    "packages/cli/src/adapters/inbound/commander/build-program.ts",
    "packages/cli/src/adapters/inbound/commander/global-flags.ts",
    "packages/cli/src/adapters/inbound/commander/ptbr-labels.ts",
    "packages/cli/src/adapters/outbound/write-output.ts",
    "packages/cli/src/domain/execution-env.ts",
    "packages/cli/src/domain/render-human.ts",
    "packages/cli/src/tui/command-host/launch-addon-view.ts",
    "packages/cli/src/tui/path-consent/launch-path-consent.tsx",
    "packages/cli/src/tui/root-shell/launch-root-shell.tsx",
    "packages/cli/src/tui/stdin.ts",
    "packages/engine/src/adapters/outbound/filesystem/atomic-write.ts",
    "packages/engine/src/adapters/outbound/filesystem/fs-cli-home.ts",
    "packages/engine/src/adapters/outbound/filesystem/journal-store.ts",
    "packages/engine/src/adapters/outbound/filesystem/scaffold-writer.ts",
    "packages/engine/src/adapters/outbound/filesystem/secrets-writer.ts",
    "packages/engine/src/adapters/outbound/filesystem/state-writer.ts",
    "packages/engine/src/adapters/outbound/inspection/manifest-importer.ts",
    "packages/engine/src/adapters/outbound/self/self-install-fs.ts",
    "packages/engine/src/adapters/outbound/self/self-retention.ts",
    "packages/engine/src/adapters/outbound/self/self-version-read.ts",
    "packages/engine/src/adapters/outbound/self/windows-path.ts",
    "packages/engine/src/adapters/outbound/shared-instance-hooks.ts",
    "packages/engine/src/adapters/outbound/telemetry/stderr-logger.ts",
    "packages/engine/src/adapters/outbound/telemetry/telemetry-worker-main.ts",
    "packages/engine/src/bootstrap/lifecycle-store.ts",
    "packages/engine/src/create-engine.ts",
    "packages/modules/addon-manager/src/application/addon-manager.flows.ts",
    "packages/modules/addon-manager/src/domain/list-view.ts",
    "packages/modules/addon-manager/src/index.ts",
    "packages/modules/addon-manager/src/tui/install-progress/UpdateProgressView.tsx",
    "packages/modules/auth-manager/src/index.ts",
    "packages/modules/config-manager/src/application/config-manager.flows.ts",
    "packages/modules/config-manager/src/index.ts",
    "packages/modules/config-manager/src/tui/config/ConfigResetView.tsx",
  ],
};
