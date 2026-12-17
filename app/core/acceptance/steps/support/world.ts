import { setWorldConstructor, World } from "@cucumber/cucumber";
import { ENTRY, launchEnv } from "./harness.ts";
import {
  createProcessScope,
  disposeScenario,
  type CliResult,
  type ProcessScope,
  type RunningCli,
  type StartOptions,
} from "./processes.ts";
import { excerpt, secretsOf } from "./redact.ts";
import type { IncomingHttpHeaders, Server } from "node:http";

/** Per-scenario state: the CLI home, the environment and the last result. */
export class CliWorld extends World {
  home: string | undefined = undefined;
  /** The temporary parent of a home that must not exist, removed by the teardown. */
  homeParent: string | undefined = undefined;
  env: Record<string, string> = {};
  private readonly processes = createProcessScope();
  result: CliResult | undefined = undefined;
  concurrentResults: CliResult[] = [];
  identityServer: Server | undefined;
  /** Trace id read from `--debug-telemetry` output, to find the same trace in the collectors. */
  traceId: string | undefined = undefined;
  /** A local server that is not a propagation target (observability scenarios). */
  thirdParty: Server | undefined = undefined;
  thirdPartyUrl: string | undefined = undefined;
  thirdPartyRequests: IncomingHttpHeaders[] = [];
  /** Global npm prefix of a CLI installed from the local registry, removed after the scenario. */
  installPrefix: string | undefined = undefined;
  installedBin: string | undefined = undefined;
  installedVersion: string | undefined = undefined;

  get cliHome(): string {
    if (this.home === undefined) throw new Error("Defina o diretório da CLI antes de executar.");
    return this.home;
  }

  get last(): CliResult {
    if (this.result === undefined) throw new Error("Nenhum comando foi executado ainda.");
    return this.result;
  }

  /** Starts an executable owned by this scenario: teardown kills it and waits for it. */
  start(command: string, args: readonly string[], options?: StartOptions): RunningCli {
    return this.processes.start(command, args, launchEnv(this.env), options);
  }

  /** Runs the test entry with the same CLI code as the shipped binary (fixture policy). */
  startCli(args: readonly string[]): RunningCli {
    return this.start(process.execPath, [ENTRY, ...args]);
  }

  /** Output of a launch as it may appear in a failure message: redacted and bounded. */
  safe(output: string): string {
    return excerpt(output, secretsOf([], this.env));
  }

  /** How the processes of this scenario ended, after `dispose`. */
  exits(): ReturnType<ProcessScope["exits"]> {
    return this.processes.exits();
  }

  async dispose(): Promise<void> {
    // Processes first: they use the local servers and write to the directories removed below.
    await this.processes.dispose();
    if (this.identityServer)
      await new Promise<void>((resolve, reject) =>
        this.identityServer!.close((error) => (error ? reject(error) : resolve())),
      );
    if (this.thirdParty)
      await new Promise<void>((resolve) => {
        this.thirdParty!.closeAllConnections();
        this.thirdParty!.close(() => resolve());
      });
    await disposeScenario(this.processes, [this.home, this.homeParent, this.installPrefix]);
  }
}

setWorldConstructor(CliWorld);
