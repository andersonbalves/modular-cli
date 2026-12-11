/** The only CLI settings an addon may read (REQ-PORT-03). */
export interface PublicCliSettings {
  readonly theme: string;
  readonly telemetryEnabled: boolean;
}

export interface ConfigPort {
  /** The value of `key` only when it is in the granted `env` permissions; otherwise `undefined` (REQ-PORT-02). */
  getEnv(key: string): string | undefined;
  getCwd(): string;
  getCliSettings(): PublicCliSettings;
  /** The addon's own section of the CLI configuration, decoded with its config schema when declared. */
  getAddonSettings<T = Readonly<Record<string, unknown>>>(): T;
}
