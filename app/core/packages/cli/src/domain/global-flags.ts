/** Flags every command accepts, before or after its path (REQ-CMD-02). */
export interface GlobalFlags {
  readonly json: boolean;
  readonly noTui: boolean;
  readonly simulateTui: boolean;
  readonly verbose: boolean;
  /** Prints the sanitized telemetry records to stderr (REQ-TEL-08). */
  readonly debugTelemetry: boolean;
  readonly theme?: string;
}
