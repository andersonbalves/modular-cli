import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { homedir } from "node:os";
import { delimiter, join, resolve } from "node:path";
import { ResultAsync, cliError, err, ok } from "@modular-cli/sdk";
import type { InstallationPort } from "@modular-cli/module-api";
import { updateCli } from "../../../application/self/flows/update/self-update.flow.js";
import type { NpmClient } from "../registry/npm-client.js";
import {
  takeLock,
  type FilesystemSafetyCheck,
  type LockMetadata,
} from "../filesystem/lock-file.js";
import { readCurrentVersion } from "./versions-fs.js";
import { readSelfVersion, listSelfVersions } from "./self-version-read.js";
import { switchPointer } from "../filesystem/pointer-dir.js";
import { uninstallCli } from "./uninstall-cli.js";

export interface InstallationRuntime {
  readonly home: string;
  readonly getNpm: () => Promise<NpmClient>;
  readonly lockMetadata: (command: string) => LockMetadata;
  readonly filesystemSafe?: FilesystemSafetyCheck;
  readonly signal?: AbortSignal;
  readonly envPath?: string;
  /** Home of the user whose shell profiles are cleaned; defaults to the OS home. */
  readonly userHome?: string;
}

export function createInstallationPort(runtime: InstallationRuntime): InstallationPort {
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
    rollback: () =>
      new ResultAsync(
        (async () => {
          const lock = await takeLock(
            join(runtime.home, "locks", "self-update.lock"),
            runtime.lockMetadata("self rollback"),
            runtime.filesystemSafe === undefined ? {} : { filesystemSafe: runtime.filesystemSafe },
          );
          if (lock.isErr()) return err(lock.error);
          try {
            const pointer = join(runtime.home, "versions", "current");
            const active = await readCurrentVersion(pointer);
            const info =
              active === undefined ? undefined : await readSelfVersion(runtime.home, active);
            if (
              info?.previous === undefined ||
              info.previous === active ||
              (await readSelfVersion(runtime.home, info.previous)) === undefined
            )
              return err(
                cliError.notFound(
                  "NO_ROLLBACK_AVAILABLE",
                  "Não há versão anterior para restaurar.",
                ),
              );
            await switchPointer(pointer, info.previous);
            return ok({ version: info.previous });
          } finally {
            await lock.value.release();
          }
        })(),
      ),
    status: () =>
      new ResultAsync(
        (async () => {
          const activeVersion = await readCurrentVersion(join(runtime.home, "versions", "current"));
          const info =
            activeVersion === undefined
              ? undefined
              : await readSelfVersion(runtime.home, activeVersion);
          if (activeVersion === undefined || info === undefined)
            return err(cliError.internal("CLI_HOME_UNAVAILABLE", "Versão ativa indisponível."));
          const bin = resolve(runtime.home, "bin");
          const normalize = (item: string) =>
            process.platform === "win32" ? resolve(item).toLowerCase() : resolve(item);
          const binOnPath = (runtime.envPath ?? process.env["PATH"] ?? "")
            .split(delimiter)
            .filter(Boolean)
            .some((entry) => normalize(entry) === normalize(bin));
          return ok({
            activeVersion,
            nodeVersion: info.nodeVersion,
            installedVersions: await listSelfVersions(runtime.home),
            channel: info.channel,
            binOnPath,
          });
        })(),
      ),
    uninstall: (request) =>
      new ResultAsync(
        uninstallCli(
          {
            home: runtime.home,
            userHome: runtime.userHome ?? homedir(),
            platform: process.platform,
            lockMetadata: runtime.lockMetadata("self uninstall"),
            ...(runtime.filesystemSafe === undefined
              ? {}
              : { filesystemSafe: runtime.filesystemSafe }),
          },
          request,
        ),
      ),
  };
}
