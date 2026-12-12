import {
  cliError,
  err,
  ok,
  type CliError,
  type PermissionDeclaration,
  type Result,
  type TrustTier,
} from "@modular-cli/sdk";
import { ceilingAllowsEnv, type PermissionCeiling } from "../policy/policy.js";

export interface ConsentInput {
  readonly packageName: string;
  readonly tier: TrustTier;
  readonly declared: PermissionDeclaration;
  readonly ceiling: PermissionCeiling;
  readonly previous: readonly string[];
  readonly trust: boolean;
  readonly grantEnv: readonly string[];
  readonly answer?: { readonly accepted: boolean; readonly env: readonly string[] };
}

export const decideConsent = (
  input: ConsentInput,
): Result<{ readonly env: readonly string[] }, CliError> => {
  if (input.tier !== "community") return ok({ env: [] });
  if (input.answer?.accepted === false || (input.answer === undefined && !input.trust)) {
    const requested = [
      ...(input.declared.auth ? ["auth"] : []),
      ...(input.declared.env ?? []),
    ].join(", ");
    return err(
      cliError.auth(
        "CONSENT_REQUIRED",
        `${input.packageName} é um addon da comunidade e pede: ${requested}.`,
        {
          hint: "Repita com --trust e --grant-env.",
        },
      ),
    );
  }
  const allowed = new Set([...input.previous, ...(input.answer?.env ?? input.grantEnv)]);
  return ok({
    env: [...new Set(input.declared.env ?? [])].filter(
      (name) => allowed.has(name) && ceilingAllowsEnv(input.ceiling, name),
    ),
  });
};
