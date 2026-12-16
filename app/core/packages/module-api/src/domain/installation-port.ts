import type { CliError, ResultAsync } from "@modular-cli/sdk";

export interface InstallationStatus {
  readonly activeVersion: string;
  readonly nodeVersion: string;
  readonly installedVersions: readonly string[];
  readonly channel: "latest" | "dev";
  readonly binOnPath: boolean;
}
export interface UpdateRequest {
  readonly version?: string;
  readonly channel?: "latest" | "dev";
}
export interface InstallationPort {
  update(
    request: UpdateRequest,
  ): ResultAsync<{ readonly version: string; readonly upToDate: boolean }, CliError>;
  rollback(): ResultAsync<{ readonly version: string }, CliError>;
  status(): ResultAsync<InstallationStatus, CliError>;
  uninstall(request: {
    readonly yes: boolean;
    readonly purge: boolean;
  }): ResultAsync<void, CliError>;
}
