import type { CliError, ResultAsync } from "@modular-cli/sdk";

export interface SessionInfo {
  readonly userId: string;
  readonly userName: string;
  readonly scopes: readonly string[];
  readonly expiresAt: number;
}
export type SessionStatus =
  | { readonly authenticated: false }
  | ({ readonly authenticated: true } & SessionInfo);
export interface SessionPort {
  login(): ResultAsync<SessionInfo, CliError>;
  logout(): ResultAsync<boolean, CliError>;
  status(): ResultAsync<SessionStatus, CliError>;
}
