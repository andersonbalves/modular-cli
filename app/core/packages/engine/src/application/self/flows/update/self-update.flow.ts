import { join } from "node:path";
import { cliError, err, ok, type CliError, type Result } from "@modular-cli/sdk";
import type { UpdateRequest } from "@modular-cli/module-api";
import {
  takeLock,
  type FilesystemSafetyCheck,
  type LockMetadata,
} from "../../../../adapters/outbound/filesystem/lock-file.js";
import type { NpmClient } from "../../../../adapters/outbound/registry/npm-client.js";
import {
  removeStagedPointerDir,
  switchPointer,
} from "../../../../adapters/outbound/filesystem/pointer-dir.js";
import { readSelfVersion } from "../../../../adapters/outbound/self/self-version-read.js";
import { collectSelfVersions } from "../../../../adapters/outbound/self/self-retention.js";
import {
  existingSelfVersion,
  prepareSelfVersion,
  recordPreviousVersion,
} from "../../../../adapters/outbound/self/self-install-fs.js";
import {
  commitVersion,
  readCurrentVersion,
  stageVersion,
} from "../../../../adapters/outbound/self/versions-fs.js";
import { resolveTarget } from "../../../../domain/self/update-plan.js";

export interface SelfUpdateDeps {
  readonly home: string;
  readonly platform: string;
  readonly arch: string;
  readonly npm: NpmClient;
  readonly signal?: AbortSignal;
  readonly lockMetadata: LockMetadata;
  readonly filesystemSafe?: FilesystemSafetyCheck;
  readonly verify: (node: string, entry: string, version: string) => Promise<boolean>;
}

export async function updateCli(
  deps: SelfUpdateDeps,
  request: UpdateRequest,
): Promise<Result<{ readonly version: string; readonly upToDate: boolean }, CliError>> {
  const lock = await takeLock(
    join(deps.home, "locks", "self-update.lock"),
    deps.lockMetadata,
    deps.filesystemSafe === undefined ? {} : { filesystemSafe: deps.filesystemSafe },
  );
  if (lock.isErr()) return err(lock.error);
  let committed = false;
  let staged:
    | { readonly tempDir: string; readonly finalDir: string; readonly version: string }
    | undefined;
  try {
    const versions = join(deps.home, "versions");
    const pointer = join(versions, "current");
    const active = await readCurrentVersion(pointer);
    if (active === undefined)
      return err(cliError.internal("CLI_HOME_UNAVAILABLE", "Versão ativa indisponível."));
    const selector = request.version ?? request.channel ?? "latest";
    const npmOptions = {
      ...(lock.value.fd === undefined ? {} : { lockFd: lock.value.fd }),
      ...(deps.signal === undefined ? {} : { signal: deps.signal }),
    };
    const viewed = await deps.npm.view("@modular-cli/cli", selector, npmOptions);
    if (viewed.isErr()) {
      const code = viewed.error.details?.["npmCode"];
      if (code === "E404" || code === "ETARGET")
        return err(
          cliError.notFound("VERSION_NOT_FOUND", `A versão ${selector} não existe no registry.`),
        );
      return err(viewed.error);
    }
    const result = viewed.value;
    const version =
      typeof result === "string"
        ? result
        : typeof result === "object" &&
            result !== null &&
            "version" in result &&
            typeof result.version === "string"
          ? result.version
          : undefined;
    if (version === undefined)
      return err(
        cliError.notFound("VERSION_NOT_FOUND", `A versão ${selector} não existe no registry.`),
      );
    const activeInfo = await readSelfVersion(deps.home, active);
    const channel =
      request.channel ??
      (request.version === undefined ? "latest" : (activeInfo?.channel ?? "latest"));
    if (request.version !== undefined && request.channel !== undefined)
      return err(cliError.validation("INVALID_TARGET", "Informe versão ou canal, não ambos."));
    const selection = request.version !== undefined ? { version: request.version } : { channel };
    const target = resolveTarget(
      { versions: [version], tags: { [channel]: version } },
      selection,
      active,
    );
    if (target.isErr()) return err(target.error);
    if (target.value.upToDate) return ok(target.value);
    staged = await stageVersion(versions, version, { allowExisting: true });
    const installed = await deps.npm.install(
      staged.tempDir,
      [`@modular-cli/cli@${version}`],
      npmOptions,
    );
    if (installed.isErr()) return err(installed.error);
    const prepared = await prepareSelfVersion(
      deps.home,
      staged,
      active,
      deps.platform,
      deps.arch,
      channel,
    );
    if (!(await deps.verify(prepared.node, prepared.temporaryEntry, version)))
      return err(
        cliError.internal(
          "UPDATE_VERIFICATION_FAILED",
          "A nova versão não pôde ser verificada; a versão atual foi mantida.",
        ),
      );
    const existing = await existingSelfVersion(staged, prepared.nodeVersion);
    if (existing !== undefined) {
      if (!(await deps.verify(prepared.node, existing.entry, version)))
        return err(
          cliError.internal(
            "UPDATE_VERIFICATION_FAILED",
            "A versão instalada não pôde ser verificada; a versão atual foi mantida.",
          ),
        );
      await recordPreviousVersion(staged, existing.metadata, active, channel);
      await switchPointer(pointer, version);
      committed = true;
      await removeStagedPointerDir(staged.tempDir);
    } else {
      await commitVersion(pointer, staged);
      committed = true;
    }
    staged = undefined;
    await collectSelfVersions(deps.home, version, active, deps.lockMetadata, deps.filesystemSafe);
    return ok({ version, upToDate: false });
  } catch {
    if (committed)
      return err(
        cliError.internal(
          "RETENTION_FAILED",
          "A CLI foi atualizada, mas não foi possível limpar versões antigas.",
        ),
      );
    return err(
      cliError.internal(
        "UPDATE_VERIFICATION_FAILED",
        "A nova versão não pôde ser verificada; a versão atual foi mantida.",
      ),
    );
  } finally {
    if (staged !== undefined) await removeStagedPointerDir(staged.tempDir);
    await lock.value.release();
  }
}
