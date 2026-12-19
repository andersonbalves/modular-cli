import type { ResultAsync } from "neverthrow";
import type { CliError } from "../errors/cli-error.js";

/** How a process ended: an exit code, or the signal that killed it. */
export interface ProcessExit {
  /** The exit code, or `null` when a signal ended the process. */
  readonly code: number | null;
  /** The signal name (for example `SIGTERM`), or `null` when the process exited by itself. */
  readonly signal: string | null;
}

/** A running child process with piped standard streams (REQ-PORT-11). */
export interface ProcessHandle {
  /** The bytes the process writes to standard output, until it closes the stream. */
  readonly stdout: AsyncIterable<Uint8Array>;
  /** The lines the process writes to standard error, without the line break. */
  readonly stderrLines: AsyncIterable<string>;
  /** Writes bytes to standard input. */
  write(bytes: Uint8Array): Promise<void>;
  /** Closes standard input. */
  end(): void;
  /** Resolves when the process ends; never rejects. */
  readonly exited: Promise<ProcessExit>;
  /** Asks the process to end, then forces it after a grace period. Safe to call more than once. */
  kill(): void;
}

/** Where and how to start a process. */
export interface SpawnOptions {
  /** Absolute path of the executable; its file name must equal the granted executable name. */
  readonly path?: string;
  /**
   * Working directory.
   *
   * @defaultValue the CLI's working directory
   */
  readonly cwd?: string;
  /** Kills the process when it aborts. */
  readonly signal?: AbortSignal;
}

/**
 * Starts the executables the Addon was granted through `permissions.spawn` (REQ-PORT-11). The Host
 * kills every process when the command ends (REQ-PORT-12).
 */
export interface ProcessPort {
  /**
   * Starts `executable` with `args`, without a shell. Fails with `AUTH/CAPABILITY_DENIED` when the
   * executable is not granted and `NOT_FOUND/EXECUTABLE_NOT_FOUND` when it does not exist.
   */
  spawn(
    executable: string,
    args: readonly string[],
    options?: SpawnOptions,
  ): ResultAsync<ProcessHandle, CliError>;
}
