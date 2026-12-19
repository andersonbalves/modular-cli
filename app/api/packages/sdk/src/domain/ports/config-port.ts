/** The only CLI settings an addon may read (REQ-PORT-03). */
export interface PublicCliSettings {
  /** Name of the active theme. */
  readonly theme: string;
  /** Whether the user allows telemetry. */
  readonly telemetryEnabled: boolean;
}

/** Read-only access to configuration. Nothing here changes a setting. */
export interface ConfigPort {
  /** The value of `key` only when it is in the granted `env` permissions; otherwise `undefined` (REQ-PORT-02). */
  getEnv(key: string): string | undefined;
  /** The directory the command was started from. */
  getCwd(): string;
  /** The CLI settings an Addon may read. */
  getCliSettings(): PublicCliSettings;
  /** The addon's own section of the CLI configuration, decoded with its config schema when declared. */
  getAddonSettings<T = Readonly<Record<string, unknown>>>(): T;
}
