import {
  cliError,
  err,
  errAsync,
  ok,
  ResultAsync,
  sdkErrors,
  type AuthPort,
  type AuthSession,
  type CliError,
  type Result,
  type SessionRequirement,
} from "@modular-cli/sdk";
import { authorizationForAudience } from "../../../domain/auth/audience.js";
import { isExpired } from "../../../domain/auth/auth.js";
import type { RefreshReason } from "../../../application/auth/refresh/refresh.flow.js";
import type { StoredTokens } from "./token-store.js";

export interface AuthBrokerDependencies {
  readonly granted: boolean;
  readonly audiences: readonly string[];
  readonly read: () => Promise<StoredTokens | null>;
  readonly refresh: (
    reason: RefreshReason,
    signal: AbortSignal,
  ) => Promise<Result<StoredTokens, CliError>>;
  readonly fetcher: typeof fetch;
  readonly signal: AbortSignal;
  readonly now?: () => number;
  readonly onDenied?: () => void;
}

export const createAuthBroker = (deps: AuthBrokerDependencies): AuthPort => {
  const load = async (onRefresh?: () => void): Promise<Result<StoredTokens | null, CliError>> => {
    if (!deps.granted) {
      deps.onDenied?.();
      return err(sdkErrors.capabilityDenied());
    }
    const tokens = await deps.read();
    if (tokens && isExpired(tokens.expiresAt, deps.now?.() ?? Date.now())) {
      onRefresh?.();
      return deps.refresh({ kind: "expired" }, deps.signal);
    }
    return ok(tokens);
  };
  const session = (tokens: StoredTokens): AuthSession => ({
    userId: tokens.claims.sub,
    userName: tokens.claims.name,
    scopes: [...tokens.scopes],
  });
  const getSession = () =>
    new ResultAsync(load().then((r) => r.map((t) => (t ? session(t) : null))));
  const requireSession = (requirement: SessionRequirement = {}) =>
    getSession().andThen((value) => {
      if (!value) return errAsync(sdkErrors.noSession());
      const missing = (requirement.scopes ?? []).filter((s) => !value.scopes.includes(s));
      return missing.length ? errAsync(sdkErrors.insufficientScopes(missing)) : ok(value);
    });
  return {
    getSession,
    requireSession,
    withSession: (fn, requirement) => requireSession(requirement).andThen(fn),
    fetch: (input, init) =>
      new ResultAsync(
        (async () => {
          if (!deps.granted) {
            deps.onDenied?.();
            return err(sdkErrors.capabilityDenied());
          }
          const url = String(input);
          if (!authorizationForAudience(url, deps.audiences, "")) {
            const host = URL.canParse(url) ? new URL(url).host : url;
            return err(
              cliError.auth(
                "HOST_NOT_ALLOWED",
                `O host ${host} não pode receber a sessão do usuário.`,
              ),
            );
          }
          let refreshedOnLoad = false;
          const loaded = await load(() => {
            refreshedOnLoad = true;
          });
          if (loaded.isErr()) return err(loaded.error);
          let tokens = loaded.value;
          if (!tokens) return err(sdkErrors.noSession());
          try {
            const request = new Request(url, { ...init, signal: deps.signal, redirect: "manual" });
            const send = (accessToken: string) => {
              const headers = new Headers(request.headers);
              headers.set("authorization", `Bearer ${accessToken}`);
              return deps.fetcher(
                new Request(request.clone(), { headers, redirect: "manual", signal: deps.signal }),
              );
            };
            let response = await send(tokens.accessToken);
            if (response.status === 401 && !refreshedOnLoad) {
              const refreshed = await deps.refresh(
                { kind: "rejected", accessToken: tokens.accessToken },
                deps.signal,
              );
              if (refreshed.isErr()) return err(refreshed.error);
              tokens = refreshed.value;
              response = await send(tokens.accessToken);
            }
            return ok(response);
          } catch (cause) {
            return err(
              deps.signal.aborted
                ? sdkErrors.operationCancelled()
                : sdkErrors.requestFailed(new URL(url).host, cause),
            );
          }
        })(),
      ),
  };
};
