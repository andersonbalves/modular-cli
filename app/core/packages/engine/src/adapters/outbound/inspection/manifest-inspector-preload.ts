import { installSharedInstanceHooks } from "../shared-instance-hooks.js";

const hostParentUrl = process.env["MODULAR_CLI_INSPECT_HOST_URL"];
const guardedRoot = process.env["MODULAR_CLI_INSPECT_GUARDED_ROOT"];

if (hostParentUrl && guardedRoot) {
  installSharedInstanceHooks({
    hostParentUrl,
    guardedRoots: [guardedRoot],
  });
}
