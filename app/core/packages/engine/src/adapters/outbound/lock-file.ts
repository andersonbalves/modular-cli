import { mkdir, open, readFile, statfs } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { cliError, err, ok, type CliError, type Result } from "@modular-cli/sdk";
import { tryLock, unlock } from "fs-native-extensions";
import { writeFileAtomic } from "./atomic-write.js";

/**
 * OS advisory-lock resources in their canonical acquisition order (D7, REQ-INST-12).
 * Multiple locks are always acquired in this order and released in reverse to prevent deadlocks.
 */
export const RESOURCE_LOCK_ORDER = ["addons", "config", "secrets"] as const;
export type LockResource = (typeof RESOURCE_LOCK_ORDER)[number];

export interface LockMetadata {
  readonly pid: number;
  readonly hostname: string;
  readonly startedAt: string;
  readonly command: string;
}

export interface HeldLock {
  /** Open descriptor may be inherited by a subprocess that must finish before the lock is released. */
  readonly fd?: number;
  release(): Promise<void>;
}

export type FilesystemSafetyCheck = (path: string) => Promise<boolean>;

export interface TakeLockOptions {
  readonly shared?: boolean;
  readonly filesystemSafe?: FilesystemSafetyCheck;
}

/**
 * Linux `statfs.type` magic numbers for local filesystems with verified POSIX advisory locking.
 * Remote / network filesystems (NFS, CIFS/SMB, 9p, FUSE/sshfs, etc.) are excluded and fail closed.
 */
const SAFE_LINUX_FS_MAGICS = new Set<number>([
  0xef53, // ext2 / ext3 / ext4
  0x01021994, // tmpfs
  0x58465342, // xfs
  0x9123683e, // btrfs
  0x2fc12fc1, // zfs
  0xf2f52010, // f2fs
  0x794c7630, // overlayfs
  0x52654973, // reiserfs
  0x3153464a, // jfs
]);

/** Pure classification of whether a Linux `statfs` filesystem magic supports safe local OS locks. */
export const isSafeLinuxFsMagic = (magic: number): boolean => SAFE_LINUX_FS_MAGICS.has(magic);

/** Pure classification of whether a Windows path targets a local drive rather than a UNC/network share. */
export const isSafeWindowsLockPath = (targetPath: string): boolean => {
  if (targetPath.startsWith("\\\\?\\UNC\\") || targetPath.startsWith("\\\\.\\")) return false;
  if (targetPath.startsWith("\\\\") && !targetPath.startsWith("\\\\?\\")) return false;
  if (targetPath.startsWith("//")) return false;
  return /^(?:\\\\\?\\)?[a-zA-Z]:[\\/]/.test(targetPath);
};

const nearestExistingDir = async (targetPath: string): Promise<string | undefined> => {
  let current = resolve(targetPath);
  for (;;) {
    try {
      await statfs(current);
      return current;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code !== "ENOENT" && code !== "ENOTDIR") return undefined;
      const parent = dirname(current);
      if (parent === current) return undefined;
      current = parent;
    }
  }
};

/**
 * Verifies that `targetPath` resides on a supported local filesystem where OS advisory locks
 * behave reliably. Fails closed on unsupported, remote, or unidentifiable filesystems (D7).
 */
export const isSafeLockFilesystem: FilesystemSafetyCheck = async (targetPath) => {
  if (process.platform === "win32") {
    return isSafeWindowsLockPath(resolve(targetPath));
  }
  const existing = await nearestExistingDir(targetPath);
  if (existing === undefined) return false;
  if (process.platform === "linux") {
    try {
      const info = await statfs(existing);
      return isSafeLinuxFsMagic(Number(info.type));
    } catch {
      return false;
    }
  }
  if (process.platform === "darwin") {
    // Local macOS paths (APFS/HFS+); reject /Volumes/ remote mounts conservatively unless root volume.
    return !existing.startsWith("/Volumes/");
  }
  return false;
};

/** Returns unique resources sorted in the total order `addons` -> `config` -> `secrets`. */
export const orderLockResources = (resources: readonly LockResource[]): readonly LockResource[] => {
  const wanted = new Set(resources);
  return RESOURCE_LOCK_ORDER.filter((resource) => wanted.has(resource));
};

const readHolderMetadata = async (infoPath: string): Promise<Partial<LockMetadata> | undefined> => {
  try {
    const raw: unknown = JSON.parse(await readFile(infoPath, "utf8"));
    if (typeof raw !== "object" || raw === null) return undefined;
    const record = raw as Record<string, unknown>;
    return {
      ...(typeof record["pid"] === "number" ? { pid: record["pid"] } : {}),
      ...(typeof record["hostname"] === "string" ? { hostname: record["hostname"] } : {}),
      ...(typeof record["startedAt"] === "string" ? { startedAt: record["startedAt"] } : {}),
      ...(typeof record["command"] === "string" ? { command: record["command"] } : {}),
    };
  } catch {
    return undefined;
  }
};

const lockUnavailable = (path: string, cause?: unknown): CliError =>
  cliError.internal("LOCK_UNAVAILABLE", `Não foi possível bloquear ${path}.`, {
    hint: `Verifique o sistema de arquivos e as permissões de ${path}.`,
    details: { path },
    cause,
  });

/**
 * Acquires a nonblocking process-held OS advisory lock on a stable lock file.
 * The lock file is never unlinked during acquisition or stale-metadata recovery (D7).
 */
export const takeLock = async (
  path: string,
  metadata: LockMetadata,
  options: TakeLockOptions | FilesystemSafetyCheck = {},
): Promise<Result<HeldLock, CliError>> => {
  const opts: TakeLockOptions =
    typeof options === "function" ? { filesystemSafe: options } : options;
  const filesystemSafe = opts.filesystemSafe ?? isSafeLockFilesystem;
  const shared = opts.shared ?? false;

  let file: Awaited<ReturnType<typeof open>> | undefined;
  try {
    if (!(await filesystemSafe(path))) return err(lockUnavailable(path));
    await mkdir(dirname(path), { recursive: true });
    file = await open(path, "a+", 0o600);
    if (!tryLock(file.fd, shared ? { shared: true } : undefined)) {
      const holder = await readHolderMetadata(`${path}.info`);
      await file.close();
      const pidSuffix = holder?.pid === undefined ? "" : ` (PID ${holder.pid})`;
      return err(
        cliError.conflict(
          "OPERATION_IN_PROGRESS",
          `Outra operação está em andamento${pidSuffix}.`,
          {
            hint: `Aguarde a liberação de ${path}.`,
            details: {
              path,
              ...(holder?.pid === undefined ? {} : { pid: holder.pid }),
              ...(holder?.hostname === undefined ? {} : { hostname: holder.hostname }),
              ...(holder?.command === undefined ? {} : { command: holder.command }),
            },
          },
        ),
      );
    }

    if (!shared) {
      await writeFileAtomic(`${path}.info`, JSON.stringify(metadata), { mode: 0o600 });
    }

    const held = file;
    let released = false;
    return ok({
      fd: held.fd,
      release: async () => {
        if (released) return;
        released = true;
        try {
          unlock(held.fd);
        } finally {
          await held.close();
        }
      },
    });
  } catch (error) {
    if (file !== undefined) await file.close().catch(() => undefined);
    return err(lockUnavailable(path, error));
  }
};

/**
 * Acquires one or more named CLI home resource locks in total order (`addons` -> `config` -> `secrets`)
 * and releases them in reverse order. If any lock fails, previously acquired locks are released immediately.
 */
export const takeResourceLocks = async (
  locksDir: string,
  resources: readonly LockResource[],
  metadata: LockMetadata,
  options: { readonly filesystemSafe?: FilesystemSafetyCheck } = {},
): Promise<Result<HeldLock, CliError>> => {
  const ordered = orderLockResources(resources);
  const acquired: HeldLock[] = [];

  for (const resource of ordered) {
    const lockPath = join(locksDir, `${resource}.lock`);
    const result = await takeLock(lockPath, metadata, options);
    if (result.isErr()) {
      for (let i = acquired.length - 1; i >= 0; i -= 1) {
        await acquired[i]!.release().catch(() => undefined);
      }
      return err(result.error);
    }
    acquired.push(result.value);
  }

  let released = false;
  return ok({
    release: async () => {
      if (released) return;
      released = true;
      for (let i = acquired.length - 1; i >= 0; i -= 1) {
        await acquired[i]!.release();
      }
    },
  });
};
