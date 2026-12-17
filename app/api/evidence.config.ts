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
    "packages/sdk/src/domain/errors/categories.ts",
    "packages/sdk/src/domain/errors/exit-codes.ts",
    "packages/sdk/src/domain/manifest/api-version.ts",
    "packages/sdk/src/domain/manifest/command-definition.ts",
    "packages/sdk/src/domain/manifest/issue.ts",
    "packages/sdk/src/domain/manifest/manifest.ts",
    "packages/sdk/src/domain/manifest/permissions.ts",
    "packages/sdk/src/testing/fakes/auth-fake.ts",
    "packages/sdk/src/testing/fakes/clock.ts",
    "packages/sdk/src/testing/fakes/config-fake.ts",
    "packages/sdk/src/testing/fakes/logger-fake.ts",
    "packages/sdk/src/testing/fakes/telemetry-fake.ts",
    "packages/sdk/src/testing/instrument-loaders.ts",
    "packages/sdk/src/testing/json-equality.ts",
    "packages/tui-components/src/domain/keymap/reserved-keys.ts",
    "packages/tui-components/src/domain/keymap/resolve-bindings.ts",
    "packages/tui-components/src/domain/layout/column-widths.ts",
    "packages/tui-components/src/domain/layout/tree-lines.ts",
    "packages/tui-components/src/domain/layout/viewport-window.ts",
    "packages/tui-components/src/domain/theme/palettes.ts",
    "packages/tui-components/src/domain/theme/resolve-tokens.ts",
    "packages/tui-components/src/tui/boundary/AddonErrorBoundary.tsx",
    "packages/tui-components/src/tui/data-display/data-display.tsx",
    "packages/tui-components/src/tui/inputs/MultiSelectList.tsx",
    "packages/tui-components/src/tui/inputs/SelectList.tsx",
    "packages/tui-components/src/tui/inputs/TextInput.tsx",
    "packages/tui-components/src/tui/inputs/list.state.ts",
    "packages/tui-components/src/tui/inputs/multi-select.state.ts",
    "packages/tui-components/src/tui/inputs/text-input.state.ts",
    "packages/tui-components/src/tui/layout/layout.tsx",
    "packages/tui-components/src/tui/providers/KeymapProvider.tsx",
    "packages/tui-components/src/tui/providers/TerminalProvider.tsx",
    "packages/tui-components/src/tui/providers/ThemeProvider.tsx",
    "packages/tui-components/src/tui/providers/use-cancelable-action.ts",
    "packages/tui-components/src/tui/runtime/mount-tui.tsx",
    "packages/tui-components/src/tui/runtime/render-to-string.tsx",
  ],
};
