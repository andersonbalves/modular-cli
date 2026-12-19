import type { ResultAsync } from "neverthrow";
import type { CliError } from "../errors/cli-error.js";

/** What an addon may know about the signed-in user. Never a token or credential (REQ-PORT-07). */
export interface AuthSession {
  readonly userId: string;
  readonly userName: string;
  readonly scopes: readonly string[];
}

export interface SessionRequirement {
  /**
   * Scopes the session must have; a session without one of them fails with `AUTH`.
   *
   * @defaultValue `[]`
   */
  readonly scopes?: readonly string[];
}

export interface AuthPort {
  getSession(): ResultAsync<AuthSession | null, CliError>;
  requireSession(requirement?: SessionRequirement): ResultAsync<AuthSession, CliError>;
  withSession<T>(
    fn: (session: AuthSession) => ResultAsync<T, CliError>,
    requirement?: SessionRequirement,
  ): ResultAsync<T, CliError>;
  /** Resolves to `Ok(Response)` for every HTTP status; only session and transport failures are `Err` (REQ-PORT-09). */
  fetch(input: string | URL, init?: RequestInit): ResultAsync<Response, CliError>;
}
