import { err, ResultAsync, type CliError, type Result } from "@modular-cli/sdk";
import type {
  AddonAdminPort,
  InstallRequest,
  InstalledAddonView,
  PreparedOperation,
} from "@modular-cli/module-api";
import type { AddonLifecycleDeps } from "../prepare/prepare.flow.js";
import type { AbortPrepared, HandleOwnership } from "../../prepared-handles.js";
import { unexpectedFailure } from "../../unexpected-failure.js";

/** What the installation entry needs from the administration port that hosts it. */
export interface InstallFlowDeps {
  /** Resolves the selected npm and inspector providers once; commit reuses them. */
  readonly lifecycleDeps: () => Promise<AddonLifecycleDeps>;
  readonly loadAbort: () => Promise<AbortPrepared>;
  /** Hands the prepared transaction to the command-scoped handle registry. */
  readonly register: (ownership: HandleOwnership) => PreparedOperation;
  readonly commit: AddonAdminPort["commit"];
  readonly signal?: AbortSignal;
}

/** Phase one of an installation (REQ-INST-02, REQ-MOD-05): stage, inspect and return a handle. */
export const prepareInstallOperation = (
  deps: InstallFlowDeps,
  request: InstallRequest,
): ResultAsync<PreparedOperation, CliError> =>
  new ResultAsync(
    (async (): Promise<Result<PreparedOperation, CliError>> => {
      try {
        const [{ prepareInstall }, lifecycle, abort] = await Promise.all([
          import("../prepare/prepare.flow.js"),
          deps.lifecycleDeps(),
          deps.loadAbort(),
        ]);
        const prepared = await prepareInstall(lifecycle, {
          ...request,
          ...(deps.signal === undefined ? {} : { signal: deps.signal }),
        });
        return prepared.map((transaction) =>
          deps.register({ transaction, deps: lifecycle, abort }),
        );
      } catch (cause) {
        return err(unexpectedFailure("Falha inesperada ao preparar a instalação.", cause));
      }
    })(),
  );

/** Single-call installation: prepare, then commit with the consent carried by the request. */
export const installAddon = (
  deps: InstallFlowDeps,
  request: InstallRequest,
): ResultAsync<InstalledAddonView, CliError> =>
  prepareInstallOperation(deps, request).andThen((prepared) =>
    deps
      .commit(prepared, {
        ...(request.trust === undefined ? {} : { trust: request.trust }),
        ...(request.grantEnv === undefined ? {} : { grantEnv: request.grantEnv }),
        ...(request.grantSpawn === undefined ? {} : { grantSpawn: request.grantSpawn }),
      })
      .map((views) => views[0]!),
  );
