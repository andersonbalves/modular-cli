import type { AddonContext, HeadlessContext } from "@modular-cli/sdk";
import type { AddonAdminPort } from "./addon-admin-port.js";
import type { HostQueryPort } from "./host-query-port.js";
import type { PolicyView } from "./policy-view.js";
import type { ScaffoldPort } from "./scaffold-port.js";
import type { SettingsAdminPort } from "./settings-admin-port.js";
import type { InstallationPort } from "./installation-port.js";
import type { SessionPort } from "./session-port.js";

/** Context of a module: the public addon context plus the administration ports (REQ-MOD-01). */
export interface ModuleContext extends AddonContext {
  readonly moduleId: string;
  readonly hostSdkVersion?: string;
  readonly addons: AddonAdminPort;
  readonly settings: SettingsAdminPort;
  readonly policy: PolicyView;
  readonly scaffold: ScaffoldPort;
  readonly session: SessionPort;
  readonly installation: InstallationPort;
  /** Read-only host facts for the `self` queries. */
  readonly queries: HostQueryPort;
}

/** What a module's headless handler receives: the module context plus `ui` (REQ-PRES-06). */
export type ModuleHeadlessContext = ModuleContext & HeadlessContext;
