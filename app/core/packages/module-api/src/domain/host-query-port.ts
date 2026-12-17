import type { CliError, HeadlessOutput, ResultAsync } from "@modular-cli/sdk";

export type HostQuery =
  | { readonly kind: "doctor" }
  | { readonly kind: "commands" }
  | { readonly kind: "describe"; readonly path: readonly string[] };

/** Read-only host facts: no network, no import of installed code, no write (REQ-DIAG-01, 02). */
export interface HostQueryPort {
  run(query: HostQuery): ResultAsync<HeadlessOutput, CliError>;
}
