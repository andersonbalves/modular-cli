/** Reviewed test evidence of this project (REQ-GATE-13). See `scripts/evidence.ts`. */
import type { EvidenceConfig } from "./scripts/evidence.ts";

// Report mode: enforcement starts only in reviewed scopes (`enforced`); `[]` is the rollback.
export const evidenceConfig: EvidenceConfig = {
  enforced: [],
  groups: [
    {
      test: "packages/sdk/src/domain/errors/cli-error.test.ts",
      reason: "CliError taxonomy suite",
      covers: [
        "packages/sdk/src/domain/errors/categories.ts",
        "packages/sdk/src/domain/errors/exit-codes.ts",
      ],
    },
    {
      test: "packages/sdk/src/domain/manifest/validate-manifest.test.ts",
      reason: "manifest contract suite",
      covers: [
        "packages/sdk/src/domain/manifest/api-version.ts",
        "packages/sdk/src/domain/manifest/command-definition.ts",
        "packages/sdk/src/domain/manifest/issue.ts",
        "packages/sdk/src/domain/manifest/manifest.ts",
        "packages/sdk/src/domain/manifest/permissions.ts",
      ],
    },
    {
      test: "packages/sdk/src/testing/create-test-context.test.ts",
      reason: "test context fakes suite",
      covers: [
        "packages/sdk/src/testing/fakes/auth-fake.ts",
        "packages/sdk/src/testing/fakes/clock.ts",
        "packages/sdk/src/testing/fakes/config-fake.ts",
        "packages/sdk/src/testing/fakes/logger-fake.ts",
        "packages/sdk/src/testing/fakes/telemetry-fake.ts",
      ],
    },
    {
      test: "packages/tui-components/src/domain/keymap/keymap.test.ts",
      reason: "keymap rules suite",
      covers: [
        "packages/tui-components/src/domain/keymap/reserved-keys.ts",
        "packages/tui-components/src/domain/keymap/resolve-bindings.ts",
      ],
    },
    {
      test: "packages/tui-components/src/domain/layout/layout.test.ts",
      reason: "layout rules suite",
      covers: [
        "packages/tui-components/src/domain/layout/column-widths.ts",
        "packages/tui-components/src/domain/layout/viewport-window.ts",
      ],
    },
    {
      test: "packages/tui-components/src/domain/layout/table-lines.test.ts",
      reason: "table and tree lines suite",
      covers: ["packages/tui-components/src/domain/layout/tree-lines.ts"],
    },
    {
      test: "packages/tui-components/src/domain/theme/theme.test.ts",
      reason: "theme token suite",
      covers: [
        "packages/tui-components/src/domain/theme/palettes.ts",
        "packages/tui-components/src/domain/theme/resolve-tokens.ts",
      ],
    },
    {
      test: "packages/tui-components/src/tui/boundary/boundary.test.tsx",
      reason: "error boundary suite",
      covers: ["packages/tui-components/src/tui/boundary/AddonErrorBoundary.tsx"],
    },
    {
      test: "packages/tui-components/src/tui/components.test.tsx",
      reason: "component rendering suite",
      covers: [
        "packages/tui-components/src/tui/data-display/data-display.tsx",
        "packages/tui-components/src/tui/layout/layout.tsx",
        "packages/tui-components/src/tui/providers/TerminalProvider.tsx",
        "packages/tui-components/src/tui/providers/ThemeProvider.tsx",
      ],
    },
    {
      test: "packages/tui-components/src/tui/inputs/inputs.test.tsx",
      reason: "input components suite",
      covers: [
        "packages/tui-components/src/tui/inputs/MultiSelectList.tsx",
        "packages/tui-components/src/tui/inputs/SelectList.tsx",
        "packages/tui-components/src/tui/inputs/TextInput.tsx",
      ],
    },
    {
      test: "packages/tui-components/src/tui/inputs/inputs.state.test.ts",
      reason: "input state machines suite",
      covers: [
        "packages/tui-components/src/tui/inputs/list.state.ts",
        "packages/tui-components/src/tui/inputs/multi-select.state.ts",
        "packages/tui-components/src/tui/inputs/text-input.state.ts",
      ],
    },
    {
      test: "packages/tui-components/src/tui/providers/keymap.test.tsx",
      reason: "keymap provider suite",
      covers: [
        "packages/tui-components/src/tui/providers/KeymapProvider.tsx",
        "packages/tui-components/src/tui/providers/use-cancelable-action.ts",
      ],
    },
    {
      test: "packages/tui-components/src/tui/runtime/runtime.test.tsx",
      reason: "TUI runtime suite",
      covers: [
        "packages/tui-components/src/tui/runtime/mount-tui.tsx",
        "packages/tui-components/src/tui/runtime/render-to-string.tsx",
      ],
    },
  ],
  exempt: {},
  baseline: [],
};
