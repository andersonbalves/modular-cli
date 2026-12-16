import type { CoverageOptions } from "vitest/node";

/**
 * Coverage policy shared by the project config and the gate fixtures (REQ-GATE-04).
 * Only product code under `src/` is measured; with no source files the gate passes.
 */
export const coverage: CoverageOptions = {
  provider: "v8",
  include: ["packages/**/src/**/*.{ts,tsx}"],
  exclude: [
    "**/*.test.{ts,tsx}",
    "**/*.d.ts",
    "**/bootstrap/bin.ts",
    "**/manifest-inspector-worker.ts",
    "**/telemetry-worker-entry.ts",
    "**/manifest-inspector-preload.ts",
    "**/node_modules/**",
    "**/dist/**",
  ],
  reporter: ["text"],
  thresholds: {
    lines: 90,
    "**/src/**/domain/**": { lines: 95 },
    "**/*.state.{ts,tsx}": { lines: 95 },
  },
};
