import { err, errAsync, ok, okAsync, ResultAsync } from "neverthrow";
import type { CliError } from "../../domain/errors/cli-error.js";
import { sdkErrors } from "../../domain/errors/error-codes.js";
import type { AuthPort, AuthSession, SessionRequirement } from "../../domain/ports/auth-port.js";

export interface RecordedRequest {
  readonly url: string;
  readonly method: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly body?: string;
}

/** A simulated transport failure: DNS, connection refused, timeout. */
export interface HttpTransportFailure {
  readonly transportFailure: true;
  readonly cause?: unknown;
}

export const httpTransportFailure = (cause?: unknown): HttpTransportFailure => ({
  transportFailure: true,
  ...(cause === undefined ? {} : { cause }),
});

export type HttpHandler = (
  request: RecordedRequest,
) => Response | HttpTransportFailure | Promise<Response | HttpTransportFailure>;

export interface AuthFakeOptions {
  readonly granted: boolean;
  readonly session: AuthSession | null;
  readonly http: HttpHandler | undefined;
}

const hostOf = (url: string): string => {
  try {
    return new URL(url).host;
  } catch {
    return "host desconhecido";
  }
};

const isTransportFailure = (value: unknown): value is HttpTransportFailure =>
  typeof value === "object" &&
  value !== null &&
  (value as { transportFailure?: unknown }).transportFailure === true;

/** In-memory `AuthPort`: grant, session, scope and HTTP behavior follow REQ-PORT-02, 08 and 09. */
export const createAuthFake = (options: AuthFakeOptions, requests: RecordedRequest[]): AuthPort => {
  const requireSession = (
    requirement: SessionRequirement = {},
  ): ResultAsync<AuthSession, CliError> => {
    if (!options.granted) return errAsync(sdkErrors.capabilityDenied());
    if (options.session === null) return errAsync(sdkErrors.noSession());
    const { session } = options;
    const missing = (requirement.scopes ?? []).filter((scope) => !session.scopes.includes(scope));
    return missing.length > 0
      ? errAsync(sdkErrors.insufficientScopes(missing))
      : okAsync({ ...session, scopes: [...session.scopes] });
  };

  return {
    getSession: () =>
      options.granted
        ? okAsync(
            options.session === null
              ? null
              : { ...options.session, scopes: [...options.session.scopes] },
          )
        : errAsync(sdkErrors.capabilityDenied()),
    requireSession,
    withSession: (fn, requirement) => requireSession(requirement).andThen(fn),
    fetch: (input, init) =>
      requireSession().andThen(() => {
        const url = String(input);
        const request: RecordedRequest = {
          url,
          method: (init?.method ?? "GET").toUpperCase(),
          headers: Object.fromEntries(new Headers(init?.headers).entries()),
          ...(typeof init?.body === "string" ? { body: init.body } : {}),
        };
        requests.push(request);
        const handler = options.http;
        if (handler === undefined) return errAsync(sdkErrors.requestFailed(hostOf(url)));
        return new ResultAsync(
          (async () => {
            try {
              const outcome = await handler(request);
              return isTransportFailure(outcome)
                ? err(sdkErrors.requestFailed(hostOf(url), outcome.cause))
                : ok(outcome);
            } catch (cause) {
              return err(sdkErrors.requestFailed(hostOf(url), cause));
            }
          })(),
        );
      }),
  };
};
