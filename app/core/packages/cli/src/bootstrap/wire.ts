import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { hostname } from "node:os";
import { fileURLToPath } from "node:url";
import {
  createAddonHomeReader,
  createDeferredProviders,
  createEngine,
  createFsCliHome,
  createFsOutbox,
  createWorkerSpawner,
  createManifestImporter,
  createRecorder,
  decodeBuiltinManifests,
  homePathsOf,
  installSharedInstanceHooks,
  parseDevDirectories,
  resolveHomeRoot,
} from "@modular-cli/engine";
import type { CliRuntime } from "./create-cli.js";
import type { PolicySourcePort } from "@modular-cli/engine";
import { isCiValue } from "../domain/execution-env.js";
import { createEmbeddedPolicySource } from "./embedded-policy.js";

/** Everything `wire` needs from the process, read once by `bin.ts`. */
export interface ProcessFacts {
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly cwd: string;
  readonly platform: string;
  readonly userHome: string;
  readonly version: string;
  readonly sdkVersion: string;
  readonly npmCommand?: { readonly node: string; readonly cli: string };
  readonly stdinIsTty: boolean;
  readonly stdoutIsTty: boolean;
  /** `process.stdout.columns` and `getColorDepth()`, when stdout is a terminal (REQ-PRES-04). */
  readonly stdoutColumns?: number;
  readonly stdoutColorDepth?: number;
  readonly stderrIsTty?: boolean;
  readonly stderrColumns?: number;
  readonly stdout: (text: string) => void;
  readonly stderr: (text: string) => void;
}

const BUILTIN_MANIFESTS = new URL("./builtin-manifests.json", import.meta.url);

/**
 * Composition root (`options.policySource` exists for the acceptance entry; `bin.ts` never sets it, so
 * the shipped CLI always runs the embedded policy, ADR 0009): builds the real engine from the process facts (design D1). The only place that
 * chooses concrete adapters; the TUI is loaded lazily (REQ-CMD-10).
 */
export const wire = async (
  facts: ProcessFacts,
  options: {
    readonly policySource?: PolicySourcePort;
    /** Linked package roots whose imports of shared packages use the Host's copies (REQ-DEV-12). Development entries only. */
    readonly guardedRoots?: readonly string[];
  } = {},
): Promise<CliRuntime> => {
  const root = resolveHomeRoot({
    envHome: facts.env["MODULAR_CLI_HOME"],
    cwd: facts.cwd,
    userHome: facts.userHome,
  });
  const paths = homePathsOf(root);
  const devDirectories = parseDevDirectories(facts.env["MODULAR_CLI_DEV_ADDONS"], facts.cwd);

  // One instance of the shared packages for host and addons (design D6).
  installSharedInstanceHooks({
    hostParentUrl: import.meta.url,
    guardedRoots: [paths.addonsDir, ...devDirectories, ...(options.guardedRoots ?? [])],
  });

  const clock = { now: () => Date.now() };
  const home = createFsCliHome(paths, clock);
  const builtinText = await readFile(fileURLToPath(BUILTIN_MANIFESTS), "utf8").catch(() => "");
  const engine = createEngine({
    policySource: options.policySource ?? createEmbeddedPolicySource(),
    home,
    addonHome: createAddonHomeReader(home),
    importer: createManifestImporter({ importRelease: (name) => import(name) }),
    builtinManifests: decodeBuiltinManifests(builtinText) ?? {},
    recorder: createRecorder({
      clock,
      ids: { randomHex: (bytes) => randomBytes(bytes).toString("hex") },
    }),
    clock,
    outbox: createFsOutbox(paths.outboxDir),
    worker: createWorkerSpawner({
      homeRoot: paths.root,
      locksDir: paths.locksDir,
      entry: () => fileURLToPath(import.meta.resolve("@modular-cli/engine/telemetry-worker")),
      nodePath: process.execPath,
    }),
    homeDir: facts.userHome,
    nodePath: facts.npmCommand?.node ?? process.execPath,
    pid: process.pid,
    resource: { os: facts.platform, arch: process.arch },
    tui: {
      run: async (request) => (await import("../tui/launch-tui.js")).launchAddonView(request),
    },
    // Deferred: the progress adapter loads when the first headless command opens its session (REQ-PRES-06).
    uiHost: {
      open: async (request) =>
        (await import("../adapters/outbound/ui/ui-adapter.js"))
          .createUiHost({
            write: facts.stderr,
            facts: {
              stderrIsTty: facts.stderrIsTty === true,
              ci: isCiValue(facts.env["CI"]),
              columns: facts.stderrColumns,
            },
            now: () => clock.now(),
            timers: {
              setInterval: (callback, ms) => {
                const handle = setInterval(callback, ms);
                handle.unref();
                return handle;
              },
              clearInterval: (handle) => clearInterval(handle as NodeJS.Timeout),
            },
          })
          .open(request),
    },
    writeStderr: facts.stderr,
    hostEnv: facts.env,
    cwd: facts.cwd,
    hostSdkVersion: facts.sdkVersion,
    runtimeFacts: {
      sdkVersion: facts.sdkVersion,
      nodeVersion: process.versions.node,
      platform: facts.platform,
    },
    // Deferred: nothing below loads an adapter until a module command uses it (REQ-GATE-11).
    providers: createDeferredProviders(
      facts.npmCommand === undefined ? {} : { npmCommand: facts.npmCommand },
    ),
    now: () => new Date(clock.now()).toISOString(),
    lockMetadata: (command) => ({
      pid: process.pid,
      hostname: hostname(),
      startedAt: new Date(clock.now()).toISOString(),
      command,
    }),
  });
  return {
    engine,
    version: facts.version,
    sdkVersion: facts.sdkVersion,
    writers: { stdout: facts.stdout, stderr: facts.stderr },
    stdinIsTty: facts.stdinIsTty,
    stdoutIsTty: facts.stdoutIsTty,
    ...(facts.stdoutColumns === undefined ? {} : { stdoutColumns: facts.stdoutColumns }),
    ...(facts.stdoutColorDepth === undefined ? {} : { stdoutColorDepth: facts.stdoutColorDepth }),
    env: facts.env,
    cwd: facts.cwd,
    platform: facts.platform,
    openGroupSelector: async (request) =>
      (await import("../tui/launch-tui.js")).launchGroupSelector(request),
  };
};
