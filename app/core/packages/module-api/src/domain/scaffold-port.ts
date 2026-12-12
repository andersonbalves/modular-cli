import type { CliError, ResultAsync } from "@modular-cli/sdk";

export interface ScaffoldFile {
  /** Relative path inside the generated project directory. */
  readonly path: string;
  readonly content: string;
}

/** Privileged scaffold writer exposed to modules; refuses non-empty target directories (D11, REQ-SCAF-03). */
export interface ScaffoldPort {
  writeProject(dir: string, files: readonly ScaffoldFile[]): ResultAsync<void, CliError>;
}
