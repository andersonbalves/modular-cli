import { setWorldConstructor, World } from "@cucumber/cucumber";
import { rm } from "node:fs/promises";
import type { CliResult, RunningCli } from "./harness.ts";
import type { Server } from "node:http";

/** Per-scenario state: the CLI home, the environment and the last result. */
export class CliWorld extends World {
  home: string | undefined = undefined;
  env: Record<string, string> = {};
  running: RunningCli | undefined = undefined;
  result: CliResult | undefined = undefined;
  concurrentResults: CliResult[] = [];
  identityServer: Server | undefined;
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

  async dispose(): Promise<void> {
    this.running?.child.kill("SIGKILL");
    if (this.identityServer)
      await new Promise<void>((resolve, reject) =>
        this.identityServer!.close((error) => (error ? reject(error) : resolve())),
      );
    if (this.home !== undefined) await rm(this.home, { recursive: true, force: true });
    if (this.installPrefix !== undefined)
      await rm(this.installPrefix, { recursive: true, force: true });
  }
}

setWorldConstructor(CliWorld);
