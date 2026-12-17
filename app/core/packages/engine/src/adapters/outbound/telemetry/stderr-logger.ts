import { okAsync, type LoggerPort, type LogMetadata } from "@modular-cli/sdk";
import { redactSecrets } from "../../../domain/execution/addon-settings.js";
import type { AddonScope, LogRecord } from "../../../domain/telemetry/span-record.js";
import type { Recorder } from "./recorder.js";

export interface StderrLoggerOptions {
  readonly scope: AddonScope;
  /** `--verbose`: records are written to stderr only then. */
  readonly verbose: boolean;
  /** Writes text to stderr. Injected by the shell. */
  readonly write: (text: string) => void;
  readonly recorder: Recorder;
  /** Secret setting values of the addon, never written anywhere. */
  readonly secretValues?: readonly string[];
}

/**
 * `LoggerPort` (REQ-EXEC-03): quiet without `--verbose`, every record handed to the recorder with the
 * active span id; `critical` resolves after the hand-over.
 */
export const createStderrLogger = (options: StderrLoggerOptions): LoggerPort => {
  const secrets = options.secretValues ?? [];
  const emit = (level: LogRecord["level"], message: string, metadata: LogMetadata = {}): void => {
    const safeMessage = redactSecrets(message, secrets);
    const safeMetadata = JSON.parse(
      redactSecrets(
        JSON.stringify(metadata, (_key, value: unknown) =>
          typeof value === "bigint" ? String(value) : value,
        ) ?? "{}",
        secrets,
      ),
    ) as LogMetadata;
    options.recorder.log({
      level,
      message: safeMessage,
      metadata: safeMetadata,
      scope: options.scope,
    });
    if (!options.verbose) return;
    const extra = Object.keys(safeMetadata).length === 0 ? "" : ` ${JSON.stringify(safeMetadata)}`;
    options.write(`[${level}] ${options.scope.addonId}: ${safeMessage}${extra}\n`);
  };
  return {
    debug: (message, metadata) => emit("debug", message, metadata),
    info: (message, metadata) => emit("info", message, metadata),
    warn: (message, metadata) => emit("warn", message, metadata),
    error: (message, metadata) => emit("error", message, metadata),
    critical: (message, metadata) => {
      emit("critical", message, metadata);
      return okAsync(undefined);
    },
  };
};
