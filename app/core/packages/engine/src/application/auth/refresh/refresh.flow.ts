import { err, ok, sdkErrors, type CliError, type Result } from "@modular-cli/sdk";
import type { StoredTokens, TokenStorePort } from "../../../adapters/outbound/auth/token-store.js";
import { decodeClaims, isExpired } from "../../../domain/auth/auth.js";

export interface RefreshDependencies {
  readonly issuer: string;
  readonly clientId: string;
  readonly tokenEndpoint?: string;
  readonly now: () => number;
  readonly fetcher: typeof fetch;
  readonly store: TokenStorePort;
  readonly withAuthLock: <T>(work: () => Promise<T>) => Promise<T>;
}

export type RefreshReason =
  | { readonly kind: "expired" }
  | { readonly kind: "rejected"; readonly accessToken: string };

export const refreshFlow = async (
  deps: RefreshDependencies,
  reason: RefreshReason,
  signal: AbortSignal,
): Promise<Result<StoredTokens, CliError>> =>
  deps.withAuthLock(async () => {
    const current = await deps.store.read();
    if (!current) return err(sdkErrors.noSession());
    if (
      reason.kind === "expired"
        ? !isExpired(current.expiresAt, deps.now())
        : current.accessToken !== reason.accessToken
    )
      return ok(current);
    let raw: unknown;
    try {
      let endpoint = deps.tokenEndpoint;
      if (endpoint === undefined) {
        const discoveryResponse = await deps.fetcher(
          `${deps.issuer}/.well-known/openid-configuration`,
          { signal },
        );
        if (!discoveryResponse.ok) throw new Error("discovery failed");
        const discovery: unknown = await discoveryResponse.json();
        if (
          typeof discovery !== "object" ||
          discovery === null ||
          !("token_endpoint" in discovery) ||
          typeof discovery.token_endpoint !== "string"
        )
          throw new Error("invalid discovery");
        endpoint = discovery.token_endpoint;
      }
      const response = await deps.fetcher(endpoint, {
        method: "POST",
        signal,
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "refresh_token",
          client_id: deps.clientId,
          refresh_token: current.refreshToken,
        }),
      });
      if (!response.ok) throw new Error("refresh rejected");
      raw = await response.json();
    } catch {
      if (signal.aborted) return err(sdkErrors.operationCancelled());
      await deps.store.delete();
      return err(sdkErrors.sessionExpired());
    }
    if (
      typeof raw !== "object" ||
      raw === null ||
      !("access_token" in raw) ||
      typeof raw.access_token !== "string" ||
      !("expires_in" in raw) ||
      typeof raw.expires_in !== "number"
    ) {
      await deps.store.delete();
      return err(sdkErrors.sessionExpired());
    }
    const claims = decodeClaims(raw.access_token);
    if (!claims) {
      await deps.store.delete();
      return err(sdkErrors.sessionExpired());
    }
    const updated: StoredTokens = {
      ...current,
      accessToken: raw.access_token,
      refreshToken:
        "refresh_token" in raw && typeof raw.refresh_token === "string"
          ? raw.refresh_token
          : current.refreshToken,
      expiresAt: deps.now() + raw.expires_in * 1000,
      scopes:
        "scope" in raw && typeof raw.scope === "string"
          ? raw.scope.split(/\s+/).filter(Boolean)
          : current.scopes,
      claims,
    };
    await deps.store.write(updated);
    return ok(updated);
  });
