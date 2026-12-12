/** A non-fatal finding of the host. Always goes to stderr, never changes the exit code. */
export interface HostWarning {
  /** Stable identifier (tests and tooling); the message is PT-BR for the user. */
  readonly code: string;
  readonly message: string;
}

export const warning = (code: string, message: string): HostWarning => ({ code, message });
