import type { CliError, Result, ResultAsync } from "@modular-cli/sdk";
import type { HomePaths } from "./domain/home/cli-home-layout.js";
import type { HostWarning } from "./domain/home/warnings.js";

export type { HomePaths };

type Fs = typeof import("./adapters/outbound/filesystem/generations-fs.js");
type Locks = typeof import("./adapters/outbound/filesystem/lock-file.js");

/**
 * The effects of an addon home transaction: the `addons` lock, staging, the commit journal and
 * generation cleanup. Bound to one CLI home by the composition root; required, so a memory
 * implementation can never fall back to the real file system (REQ-REPLAY-02). That holds for
 * install; update still takes the lock, recovers and stages with the adapters directly.
 */
export interface LifecycleStorePort {
  lock(
    metadata: import("./adapters/outbound/filesystem/lock-file.js").LockMetadata,
    options: import("./adapters/outbound/filesystem/lock-file.js").TakeLockOptions,
  ): ReturnType<Locks["takeResourceLocks"]>;
  /** Replays or discards a pending journal, under the held lock. */
  recover(): Promise<Result<unknown, CliError>>;
  stage(): ReturnType<Fs["stageGeneration"]>;
  discard(stagedDir: string): Promise<void>;
  commit(
    journal: import("./adapters/outbound/filesystem/journal-store.js").CommitJournal,
    options?: import("./application/addons/journal-recovery.js").CommitBoundaryOptions,
  ): Promise<void>;
  collect(
    current: number,
    previous: number | undefined,
    metadata: import("./adapters/outbound/filesystem/lock-file.js").LockMetadata,
    options: import("./adapters/outbound/filesystem/lock-file.js").TakeLockOptions,
  ): Promise<unknown>;
}

/** Source of the addon policy. Returns raw data that the engine validates (ADR 0009). */
export interface PolicySourcePort {
  load(): Result<unknown, CliError>;
}

/** Wall clock, injected so the core stays deterministic. */
export interface ClockPort {
  /** Milliseconds since the Unix epoch. */
  now(): number;
}

/** Random identifiers, injected so tests can be deterministic. */
export interface IdsPort {
  /** `byteLength` random bytes as lowercase hex. */
  randomHex(byteLength: number): string;
}

/** Access to the CLI home. Reads take no locks; writes replace files atomically (REQ-HOME-06). */
export interface CliHomePort {
  readonly paths: HomePaths;
  /** Creates the directories, checks they are writable and removes stale temporary files. */
  ensure(): ResultAsync<readonly HostWarning[], CliError>;
  /** File text, or `undefined` when the file does not exist. A failure is a non-fatal read error. */
  readText(path: string): ResultAsync<string | undefined, CliError>;
  /** POSIX mode bits of a file, or `undefined` when it does not exist. */
  fileMode(path: string): ResultAsync<number | undefined, CliError>;
  writeAtomic(
    path: string,
    content: string,
    options?: { readonly mode?: number },
  ): ResultAsync<void, CliError>;
}

/** What the active addon home generation contains. */
export interface AddonHomeSnapshot {
  readonly packages: readonly import("./domain/discovery/reconcile-installed.js").InstalledPackage[];
  readonly warnings: readonly HostWarning[];
}

/** Reads the addon home (npm project) once per run. An absent pointer means no installed addons. */
export interface AddonHomePort {
  read(): ResultAsync<AddonHomeSnapshot, CliError>;
}

/** A package whose manifest module can be imported (installed package or development directory). */
export interface ImportTarget {
  readonly packageName: string;
  /** Package directory; absent for code that ships inside the CLI release (modules, built-ins). */
  readonly directory?: string;
}

/** Imports addon code. The only place (with stage 2 loading) where addon top-level code runs. */
export interface ManifestImporterPort {
  /** The default export of the package's entry module, unvalidated. Fails with `ADDON_LOAD_FAILED`. */
  importManifest(target: ImportTarget): ResultAsync<unknown, CliError>;
}

export interface TuiRunRequest {
  readonly addonId: string;
  /** The command being run, for the Host frame's header (REQ-TUI-19). */
  readonly commandPath: readonly string[];
  readonly view: import("@modular-cli/sdk").TuiView;
  readonly input: import("@modular-cli/sdk").CommandInput;
  readonly context: import("@modular-cli/sdk").AddonContext;
  readonly theme: string;
  /** The module asked to be drawn on the alternate screen (REQ-ADDON-10). */
  readonly fullScreen: boolean;
  /** The view threw while rendering. */
  readonly onError: (error: CliError) => void;
}

/** Mounts a TUI view and resolves with its exit code. Implemented by the `cli` shell (loads `react`/`ink` lazily). */
export interface TuiPort {
  run(request: TuiRunRequest): Promise<number>;
}

/** What the host needs to open the progress surface of one headless command. */
export interface UiSessionRequest {
  readonly verbose: boolean;
  /** `--json`: stdout carries one envelope, so progress stays off. */
  readonly json: boolean;
  /** Aborted by the first SIGINT: the active line is cleared before the outcome is reported (REQ-PRES-10). */
  readonly signal: AbortSignal;
}

/** The progress surface of one headless command: `ui` for the handler and the stderr everything else shares. */
export interface UiSession {
  readonly ui: import("@modular-cli/sdk").UiPort;
  /** The only way to write to stderr while the command runs, so logs and the active line never interleave. */
  readonly writeStderr: (text: string) => void;
  /** Closes handles left open, clears the line and restores the cursor. Never throws. */
  close(): void;
}

/** Opens the `ui` session of a headless command. Implemented by the `cli` shell (REQ-PRES-06). */
export interface UiHostPort {
  open(request: UiSessionRequest): Promise<UiSession>;
}

/** A file of `outbox/`: JSONL of one execution's sanitized telemetry (ADR 0005). */
export interface OutboxEntry {
  readonly name: string;
  readonly size: number;
}

/** The outbox directory. Writes are atomic (temporary file, then rename). */
export interface OutboxPort {
  list(): ResultAsync<readonly OutboxEntry[], CliError>;
  remove(name: string): ResultAsync<void, CliError>;
  write(name: string, content: string): ResultAsync<void, CliError>;
}

/** Starts the detached telemetry worker when none is running (REQ-TEL-06). Never waits for it. */
export interface TelemetryWorkerPort {
  ensureRunning(endpoint: string): ResultAsync<"started" | "running", CliError>;
}

/** What a session port needs; the adapter is chosen by the composition root. */
export type SessionPortInput = Parameters<
  typeof import("./adapters/outbound/auth/session-port.js").createSessionPort
>[0];

/** What an installation port needs; the adapter is chosen by the composition root. */
export type InstallationPortInput =
  import("./adapters/outbound/self/installation-port.js").InstallationRuntime;

/**
 * Concrete adapters handed to the application instead of being selected there (REQ-GATE-11, ADR
 * 0011). A composition root builds them; each one loads its adapter on first use, so warm
 * `--help` and `--version` never load any of them.
 */
export interface AdapterProviders {
  readonly npm: () => Promise<import("./adapters/outbound/registry/npm-client.js").NpmClient>;
  readonly inspector: () => Promise<
    import("./adapters/outbound/inspection/manifest-inspector.js").ManifestInspector
  >;
  readonly lifecycleStore: (paths: HomePaths) => Promise<LifecycleStorePort>;
  readonly scaffold: import("@modular-cli/module-api").ScaffoldPort;
  readonly session: (
    input: SessionPortInput,
  ) => Promise<import("@modular-cli/module-api").SessionPort>;
  readonly installation: (
    input: InstallationPortInput,
  ) => Promise<import("@modular-cli/module-api").InstallationPort>;
}
