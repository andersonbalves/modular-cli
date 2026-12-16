import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { ResultAsync, cliError, err } from "@modular-cli/sdk";
import type { InstallationPort } from "@modular-cli/module-api";
import { updateCli } from "../../application/self/flows/update/update.flow.js";
import type { NpmClient } from "./npm-client.js";
import type { FilesystemSafetyCheck, LockMetadata } from "./lock-file.js";

export interface InstallationRuntime {
  readonly home: string;
  readonly getNpm: () => Promise<NpmClient>;
  readonly lockMetadata: (command: string) => LockMetadata;
  readonly filesystemSafe?: FilesystemSafetyCheck;
  readonly signal?: AbortSignal;
}

export function createInstallationPort(runtime: InstallationRuntime): InstallationPort {
  const unavailable = () =>
    new ResultAsync(
      Promise.resolve(err(cliError.internal("NOT_IMPLEMENTED", "Operação indisponível."))),
    );
  return {
    update: (request) =>
      new ResultAsync(
        (async () => {
          const npm = await runtime.getNpm();
          return updateCli(
            {
              home: runtime.home,
              platform: process.platform,
              arch: process.arch,
              npm,
              lockMetadata: runtime.lockMetadata("self update"),
              ...(runtime.signal === undefined ? {} : { signal: runtime.signal }),
              ...(runtime.filesystemSafe === undefined
                ? {}
                : { filesystemSafe: runtime.filesystemSafe }),
              verify: async (node, entry, version) => {
                try {
                  const { stdout } = await promisify(execFile)(node, [entry, "--version"], {
                    timeout: 30000,
                  });
                  return stdout.trim() === version;
                } catch {
                  return false;
                }
              },
            },
            request,
          );
        })(),
      ),
    rollback: unavailable,
    status: unavailable,
    uninstall: unavailable,
  };
}
