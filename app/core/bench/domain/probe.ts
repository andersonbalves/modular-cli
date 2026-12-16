/** What one instrumented run loaded and touched. */
export interface Probe {
  readonly command: string;
  readonly addons: number;
  readonly cache: string;
  readonly modules: number;
  /** Distinct installed addon packages whose code was resolved. */
  readonly addonPackages: number;
  /** react, ink, tui-components and TUI layer modules. */
  readonly uiModules: number;
  readonly fsCalls: number;
}

/**
 * Warm runs that broke lazy loading (REQ-CMD-10). Only the warm condition is judged: cold, corrupt
 * and stale rebuilds import manifests by design (REQ-DISC-03/04) and are reported as observed.
 */
export const lazyViolations = (probes: readonly Probe[]): readonly Probe[] =>
  probes.filter(
    (probe) =>
      probe.cache === "warm" &&
      probe.command !== "tui" &&
      (probe.addonPackages > 0 || probe.uiModules > 0),
  );
