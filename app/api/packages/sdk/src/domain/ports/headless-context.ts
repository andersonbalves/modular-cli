import type { AddonContext } from "./addon-context.js";
import type { UiPort } from "./ui-port.js";

/** What a headless handler receives: the addon context plus `ui`. Views get the plain `AddonContext` (REQ-PORT-01). */
export interface HeadlessContext extends AddonContext {
  /** Spinners and progress bars written to stderr. */
  readonly ui: UiPort;
}
