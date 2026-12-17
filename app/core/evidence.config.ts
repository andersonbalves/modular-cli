/** Reviewed test evidence of this project (REQ-GATE-13). See `scripts/evidence.ts`. */
import type { EvidenceConfig } from "./scripts/evidence.ts";

// Report mode: enforcement starts only in reviewed scopes (`enforced`); `[]` is the rollback.
export const evidenceConfig: EvidenceConfig = {
  // Installation pilot.
  enforced: [
    "packages/engine/src/domain/install/",
    "packages/engine/src/domain/policy/",
    "packages/engine/src/application/addons/",
  ],
  groups: [
    {
      test: "packages/cli/src/adapters/inbound/commander/commander.test.ts",
      reason: "commander adapter suite",
      covers: [
        "packages/cli/src/adapters/inbound/commander/build-program.ts",
        "packages/cli/src/adapters/inbound/commander/global-flags.ts",
        "packages/cli/src/adapters/inbound/commander/ptbr-labels.ts",
      ],
    },
    {
      test: "packages/cli/src/domain/cli-domain.test.ts",
      reason: "cli domain suite",
      covers: [
        "packages/cli/src/domain/execution-env.ts",
        "packages/cli/src/domain/render-human.ts",
      ],
    },
    {
      test: "packages/engine/test/fs-cli-home.test.ts",
      reason: "CLI home integration",
      covers: [
        "packages/engine/src/adapters/outbound/filesystem/atomic-write.ts",
        "packages/engine/src/adapters/outbound/filesystem/fs-cli-home.ts",
        "packages/engine/src/domain/home/warnings.ts",
      ],
    },
    {
      test: "packages/engine/src/application/addons/journal-recovery.test.ts",
      reason: "journal recovery integration",
      covers: [
        "packages/engine/src/adapters/outbound/filesystem/journal-store.ts",
        "packages/engine/src/adapters/outbound/filesystem/secrets-writer.ts",
      ],
    },
    {
      test: "packages/engine/src/application/addons/admin-writes.test.ts",
      reason: "administrative writes integration",
      covers: ["packages/engine/src/adapters/outbound/filesystem/state-writer.ts"],
    },
    {
      test: "packages/engine/src/application/admin-reads/module-writes.test.ts",
      reason: "module write port integration",
      covers: [
        "packages/engine/src/adapters/outbound/filesystem/scaffold-writer.ts",
        "packages/engine/src/application/addons/addon-admin.ts",
        "packages/engine/src/application/addons/abort-prepared.ts",
        "packages/engine/src/application/addons/prepared-handles.ts",
        "packages/engine/src/application/addons/unexpected-failure.ts",
      ],
    },
    {
      test: "packages/engine/src/application/addons/prepare-commit.flow.test.ts",
      reason: "prepare and commit integration",
      covers: [
        "packages/engine/src/application/addons/flows/prepare/prepare.flow.ts",
        "packages/engine/src/application/addons/flows/commit/commit.flow.ts",
      ],
    },
    {
      test: "packages/engine/src/application/addons/lifecycle-ops.test.ts",
      reason: "addon lifecycle integration",
      covers: [
        "packages/engine/src/application/addons/flows/rollback/rollback.flow.ts",
        "packages/engine/src/application/addons/flows/uninstall/uninstall.flow.ts",
        "packages/engine/src/application/addons/flows/addon-update/addon-update.flow.ts",
      ],
    },
    {
      test: "packages/engine/test/refresh-manifest-cache.test.ts",
      reason: "manifest cache refresh integration",
      covers: [
        "packages/engine/src/application/boot/refresh-manifest-cache.ts",
        "packages/engine/src/adapters/outbound/inspection/manifest-importer.ts",
        "packages/engine/src/domain/errors/engine-errors.ts",
      ],
    },
    {
      test: "packages/engine/src/adapters/outbound/self/versions-fs.test.ts",
      reason: "self version store suite",
      covers: ["packages/engine/src/adapters/outbound/self/self-retention.ts"],
    },
    {
      test: "packages/engine/src/adapters/outbound/telemetry/recorder.test.ts",
      reason: "telemetry recorder suite",
      covers: ["packages/engine/src/adapters/outbound/telemetry/stderr-logger.ts"],
    },
    {
      test: "packages/engine/test/admin-reads.test.ts",
      reason: "administrative reads integration",
      covers: [
        "packages/engine/src/application/admin-reads/build-module-context.ts",
        "packages/engine/src/application/admin-reads/policy-view.ts",
        "packages/engine/src/application/admin-reads/list-addons.ts",
        "packages/engine/src/application/admin-reads/settings-view.ts",
      ],
    },
    {
      test: "packages/engine/test/boot.flow.test.ts",
      reason: "boot flow integration",
      covers: ["packages/engine/src/application/boot/boot.flow.ts"],
    },
    {
      test: "packages/engine/test/addon-sdk-compatibility.test.ts",
      reason: "addon SDK compatibility integration",
      covers: ["packages/engine/src/application/boot/check-addon-sdk.ts"],
    },
    {
      test: "packages/engine/src/application/config/config.flow.test.ts",
      reason: "config flows suite",
      covers: [
        "packages/engine/src/application/config/reset.flow.ts",
        "packages/engine/src/application/config/set-addon-setting.flow.ts",
        "packages/engine/src/application/config/set-setting.flow.ts",
        "packages/engine/src/application/config/show-cli-settings.ts",
      ],
    },
    {
      test: "packages/engine/test/run-command.flow.test.ts",
      reason: "command execution integration",
      covers: [
        "packages/engine/src/application/run-command/run-command.flow.ts",
        "packages/engine/src/application/run-command/invalidate-cache.ts",
      ],
    },
    {
      test: "packages/engine/test/create-engine.test.ts",
      reason: "engine composition integration",
      covers: ["packages/engine/src/create-engine.ts"],
    },
    {
      test: "packages/engine/src/domain/discovery/plan-cache.test.ts",
      reason: "manifest cache planning suite",
      covers: ["packages/engine/src/domain/discovery/cache-entry.ts"],
    },
    {
      test: "packages/engine/src/domain/discovery/reconcile-installed.test.ts",
      reason: "installed reconciliation suite",
      covers: ["packages/engine/src/domain/discovery/read-installed.ts"],
    },
    {
      test: "packages/cli/src/bootstrap/builtin-manifests.test.ts",
      reason: "built-in manifests suite",
      covers: ["packages/engine/src/domain/discovery/validate-source-manifest.ts"],
    },
    {
      test: "packages/engine/src/domain/install/generation.test.ts",
      reason: "generation and journal rules suite",
      covers: [
        "packages/engine/src/domain/install/journal.ts",
        "packages/engine/src/domain/install/plan-generation.ts",
      ],
    },
    {
      test: "packages/engine/src/adapters/outbound/self/shims.test.ts",
      reason: "shim rendering suite",
      covers: ["packages/engine/src/domain/self/shims.ts"],
    },
    {
      test: "packages/engine/src/domain/telemetry/telemetry.test.ts",
      reason: "telemetry domain suite",
      covers: [
        "packages/engine/src/domain/telemetry/ids.ts",
        "packages/engine/src/domain/telemetry/span-record.ts",
      ],
    },
    {
      test: "packages/modules/addon-manager/src/adapters/inbound/addon-manager.handlers.test.ts",
      reason: "addon-manager handlers suite",
      covers: [
        "packages/modules/addon-manager/src/application/addon-manager.flows.ts",
        "packages/modules/addon-manager/src/domain/list-view.ts",
        "packages/modules/addon-manager/src/index.ts",
      ],
    },
    {
      test: "packages/modules/addon-manager/src/tui/install-progress/InstallProgressView.test.tsx",
      reason: "progress views suite",
      covers: ["packages/modules/addon-manager/src/tui/install-progress/UpdateProgressView.tsx"],
    },
    {
      test: "packages/modules/auth-manager/src/adapters/inbound/auth-manager.handlers.test.ts",
      reason: "auth-manager handlers suite",
      covers: ["packages/modules/auth-manager/src/index.ts"],
    },
    {
      test: "packages/modules/config-manager/src/adapters/inbound/config-manager.handlers.test.ts",
      reason: "config-manager handlers suite",
      covers: [
        "packages/modules/config-manager/src/index.ts",
        "packages/modules/config-manager/src/application/config-manager.flows.ts",
      ],
    },
    {
      test: "packages/modules/config-manager/src/tui/config/ConfigView.test.tsx",
      reason: "config views suite",
      covers: ["packages/modules/config-manager/src/tui/config/ConfigResetView.tsx"],
    },
  ],
  exempt: {
    "packages/cli/src/bin.ts": "process entry point, exercised by cli/test/bin.integration.test.ts",
    "packages/engine/src/adapters/outbound/telemetry/telemetry-worker-entry.ts":
      "detached worker entry point",
    "packages/engine/src/adapters/outbound/inspection/manifest-inspector-preload.ts":
      "child process preload entry point",
    "packages/engine/src/adapters/outbound/inspection/manifest-inspector-worker.ts":
      "child process entry point",
  },
  baseline: [],
};
