import {
  cliError,
  err,
  ok,
  type CliError,
  type PermissionDeclaration,
  type Result,
  type TrustTier,
} from "@modular-cli/sdk";
import { ceilingAllowsEnv, ceilingAllowsSpawn, type PermissionCeiling } from "../policy/policy.js";

export interface ConsentInput {
  readonly packageName: string;
  readonly tier: TrustTier;
  readonly declared: PermissionDeclaration;
  readonly ceiling: PermissionCeiling;
  readonly previous: readonly string[];
  /** Executables granted before (an update keeps them; REQ-INST-07). */
  readonly previousSpawn?: readonly string[];
  readonly trust: boolean;
  readonly grantEnv: readonly string[];
  /** Executables listed in `--grant-spawn`. */
  readonly grantSpawn?: readonly string[];
  readonly answer?: {
    readonly accepted: boolean;
    readonly env: readonly string[];
    readonly spawn?: readonly string[];
  };
}

export interface ConsentDecision {
  readonly env: readonly string[];
  readonly spawn: readonly string[];
}

export const decideConsent = (input: ConsentInput): Result<ConsentDecision, CliError> => {
  if (input.tier !== "community") return ok({ env: [], spawn: [] });
  if (input.answer?.accepted === false || (input.answer === undefined && !input.trust)) {
    const requested = [
      ...(input.declared.auth ? ["auth"] : []),
      ...(input.declared.env ?? []),
      ...(input.declared.spawn ?? []).map((name) => `executar ${name}`),
    ].join(", ");
    return err(
      cliError.auth(
        "CONSENT_REQUIRED",
        `${input.packageName} é um addon da comunidade e pede: ${requested}.`,
        {
          hint: "Repita com --trust, --grant-env e --grant-spawn.",
        },
      ),
    );
  }
  const allowed = new Set([...input.previous, ...(input.answer?.env ?? input.grantEnv)]);
  const allowedSpawn = new Set([
    ...(input.previousSpawn ?? []),
    ...(input.answer?.spawn ?? input.grantSpawn ?? []),
  ]);
  return ok({
    env: [...new Set(input.declared.env ?? [])].filter(
      (name) => allowed.has(name) && ceilingAllowsEnv(input.ceiling, name),
    ),
    // Without `--grant-spawn` the addon is committed with no executable: `--trust` alone never grants one.
    spawn: [...new Set(input.declared.spawn ?? [])].filter(
      (name) => allowedSpawn.has(name) && ceilingAllowsSpawn(input.ceiling, name),
    ),
  });
};
