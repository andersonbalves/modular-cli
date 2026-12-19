import type { ResultAsync } from "neverthrow";
import type { CliError } from "../errors/cli-error.js";

/** What an addon may know about the signed-in user. Never a token or credential (REQ-PORT-07). */
export interface AuthSession {
  /** Stable identifier of the user. */
  readonly userId: string;
  /** Name shown to people. */
  readonly userName: string;
  /** Scopes the session carries. */
  readonly scopes: readonly string[];
}

/** What a session must have for a call to proceed. */
export interface SessionRequirement {
  /**
   * Scopes the session must have; a session without one of them fails with `AUTH`.
   *
   * @defaultValue `[]`
   */
  readonly scopes?: readonly string[];
}

/** The signed-in user's session and authenticated requests. The Addon needs the `auth` permission. */
export interface AuthPort {
  /** The current session, or `null` when nobody is signed in. */
  getSession(): ResultAsync<AuthSession | null, CliError>;
  /** The current session; fails with `AUTH` when there is none or it lacks a required scope. */
  requireSession(requirement?: SessionRequirement): ResultAsync<AuthSession, CliError>;
  /** Runs `fn` with the session once the requirement is met, and returns its result unchanged. */
  withSession<T>(
    fn: (session: AuthSession) => ResultAsync<T, CliError>,
    requirement?: SessionRequirement,
  ): ResultAsync<T, CliError>;
  /** Resolves to `Ok(Response)` for every HTTP status; only session and transport failures are `Err` (REQ-PORT-09). */
  fetch(input: string | URL, init?: RequestInit): ResultAsync<Response, CliError>;
}
