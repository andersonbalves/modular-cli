import { cliError, err, ok, type CliError, type Result } from "@modular-cli/sdk";
import type { BrowserPort } from "../../../adapters/outbound/auth/auth-browser.js";
import type { StoredTokens } from "../../../adapters/outbound/auth/token-store.js";
import {
  authorizationUrl,
  decodeClaims,
  pkceChallenge,
  sameState,
  stateFromBytes,
  verifierFromBytes,
} from "../../../domain/auth/auth.js";
import type { Policy } from "../../../domain/policy/policy.js";

export interface CallbackListener {
  readonly redirectUri: string;
  wait(signal: AbortSignal): Promise<Readonly<{ state: string | null; code: string | null }>>;
  close(): Promise<void>;
}

export interface LoginDependencies {
  readonly identity: Policy["identity"];
  readonly randomBytes: () => Uint8Array;
  readonly now: () => number;
  readonly fetcher: typeof fetch;
  readonly listen: () => Promise<CallbackListener>;
  readonly browser: BrowserPort;
  readonly withAuthLock: (operation: () => Promise<void>) => Promise<void>;
  readonly save: (tokens: StoredTokens) => Promise<void>;
}

const failed = () => cliError.auth("LOGIN_FAILED", "Falha no login.", { hint: "Tente novamente." });
const record = (x: unknown): x is Record<string, unknown> =>
  typeof x === "object" && x !== null && !Array.isArray(x);

export const loginFlow = async (
  deps: LoginDependencies,
  signal: AbortSignal,
): Promise<Result<StoredTokens["claims"], CliError>> => {
  let discovery: unknown;
  try {
    const response = await deps.fetcher(
      `${deps.identity.issuer}/.well-known/openid-configuration`,
      { signal },
    );
    if (!response.ok) throw new Error("discovery failed");
    discovery = await response.json();
  } catch {
    return err(
      signal.aborted
        ? cliError.cancelled()
        : cliError.network(
            "IDENTITY_PROVIDER_UNAVAILABLE",
            "Não foi possível acessar o provedor de identidade.",
            { hint: "Verifique sua conexão ou VPN." },
          ),
    );
  }
  if (
    !record(discovery) ||
    typeof discovery["authorization_endpoint"] !== "string" ||
    typeof discovery["token_endpoint"] !== "string"
  )
    return err(failed());
  const verifier = verifierFromBytes(deps.randomBytes());
  const state = stateFromBytes(deps.randomBytes());
  const listener = await deps.listen();
  try {
    const url = authorizationUrl(discovery["authorization_endpoint"], {
      clientId: deps.identity.clientId,
      redirectUri: listener.redirectUri,
      scopes: deps.identity.scopes,
      state,
      challenge: pkceChallenge(verifier),
    });
    const browserFailure = deps.browser.open(url, signal).then(() => new Promise<never>(() => {}));
    const callback = await Promise.race([listener.wait(signal), browserFailure]);
    if (!sameState(state, callback.state) || !callback.code) return err(failed());
    const response = await deps.fetcher(discovery["token_endpoint"], {
      method: "POST",
      signal,
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        client_id: deps.identity.clientId,
        redirect_uri: listener.redirectUri,
        code: callback.code,
        code_verifier: verifier,
      }),
    });
    if (!response.ok) return err(failed());
    const raw: unknown = await response.json();
    if (
      !record(raw) ||
      typeof raw["access_token"] !== "string" ||
      typeof raw["refresh_token"] !== "string" ||
      typeof raw["expires_in"] !== "number"
    )
      return err(failed());
    const claims = decodeClaims(raw["access_token"]);
    if (!claims) return err(failed());
    const scopes =
      typeof raw["scope"] === "string"
        ? raw["scope"].split(/\s+/).filter(Boolean)
        : [...deps.identity.scopes];
    const tokens: StoredTokens = {
      schemaVersion: 1,
      accessToken: raw["access_token"],
      refreshToken: raw["refresh_token"],
      expiresAt: deps.now() + raw["expires_in"] * 1000,
      scopes,
      claims,
    };
    await deps.withAuthLock(() => deps.save(tokens));
    return ok(claims);
  } catch (error) {
    if (signal.aborted || (error instanceof Error && error.message === "cancelled"))
      return err(cliError.cancelled());
    if (error instanceof Error && error.message === "timeout")
      return err(cliError.auth("LOGIN_TIMEOUT", "O login expirou sem resposta."));
    return err(failed());
  } finally {
    await listener.close();
  }
};
