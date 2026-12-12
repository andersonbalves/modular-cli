import { access, copyFile, mkdir, readdir, readFile, rename, rm } from "node:fs/promises";
import { join } from "node:path";
import { cliError, err, ok, type CliError, type Result } from "@modular-cli/sdk";
import { generationOfPointer } from "../../domain/discovery/read-installed.js";
import {
  planGeneration,
  planGenerationCollection,
} from "../../domain/install/plan-generation.js";
import { writeFileAtomic } from "./atomic-write.js";
import {
  takeLock,
  type FilesystemSafetyCheck,
  type HeldLock,
  type LockMetadata,
} from "./lock-file.js";

const EMPTY_PACKAGE_JSON = `${JSON.stringify(
  { name: "modular-cli-addons", private: true, dependencies: {} },
  null,
  2,
)}\n`;

export interface GenerationPaths {
  readonly currentPointer: string;
  readonly generationsDir: string;
  readonly locksDir: string;
}

export interface StagedGeneration {
  readonly generation: number;
  readonly tempDir: string;
  readonly finalDir: string;
  readonly previous: number | undefined;
}

export interface HeldGenerationLease {
  readonly generation: number | undefined;
  release(): Promise<void>;
}

export interface RollbackTarget {
  readonly generation: number;
  readonly stateSnapshot: string | undefined;
}

const exists = async (path: string): Promise<boolean> => {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
};

export const generationLeasePath = (locksDir: string, generation: number): string =>
  join(locksDir, `generation-${generation}.lease`);

export const readCurrentGeneration = async (
  currentPointer: string,
): Promise<number | undefined> => {
  let raw: string;
  try {
    raw = await readFile(currentPointer, "utf8");
  } catch {
    return undefined;
  }
  const token = generationOfPointer(raw);
  if (token === undefined || !/^(0|[1-9]\d*)$/.test(token)) return undefined;
  const parsed = Number(token);
  return Number.isSafeInteger(parsed) ? parsed : undefined;
};

export const listGenerationEntries = async (generationsDir: string): Promise<readonly string[]> => {
  try {
    return await readdir(generationsDir);
  } catch {
    return [];
  }
};

/**
 * Acquires a shared OS lease for the currently active generation, re-reading `addons/current`
 * after lock acquisition and retrying if the pointer moved concurrently (D1, REQ-INST-04).
 */
export const acquireGenerationReaderLease = async (
  paths: Pick<GenerationPaths, "currentPointer" | "locksDir">,
  metadata: LockMetadata,
  options: { readonly filesystemSafe?: FilesystemSafetyCheck; readonly maxRetries?: number } = {},
): Promise<Result<HeldGenerationLease, CliError>> => {
  const maxRetries = options.maxRetries ?? 5;
  for (let attempt = 0; attempt < maxRetries; attempt += 1) {
    const active = await readCurrentGeneration(paths.currentPointer);
    if (active === undefined) {
      return ok({ generation: undefined, release: async () => undefined });
    }
    const lockOptions =
      options.filesystemSafe === undefined
        ? { shared: true as const }
        : { shared: true as const, filesystemSafe: options.filesystemSafe };
    const lease = await takeLock(
      generationLeasePath(paths.locksDir, active),
      metadata,
      lockOptions,
    );
    if (lease.isErr()) return err(lease.error);

    const rechecked = await readCurrentGeneration(paths.currentPointer);
    if (rechecked === active) {
      return ok({ generation: active, release: () => lease.value.release() });
    }
    await lease.value.release();
  }
  return err(
    cliError.conflict(
      "OPERATION_IN_PROGRESS",
      "A geração ativa mudou repetidamente durante a leitura.",
      { hint: "Tente novamente." },
    ),
  );
};

/**
 * Prepares a new uncommitted staging directory `generations/<n>.tmp/`, removes abandoned `*.tmp`
 * directories from earlier interrupted runs, and copies `package.json` + `package-lock.json`
 * from the active generation when present (D1, REQ-INST-04).
 */
export const stageGeneration = async (
  paths: Pick<GenerationPaths, "currentPointer" | "generationsDir">,
): Promise<StagedGeneration> => {
  await mkdir(paths.generationsDir, { recursive: true });
  const active = await readCurrentGeneration(paths.currentPointer);
  const entries = await listGenerationEntries(paths.generationsDir);
  const plan = planGeneration(active, entries);

  for (const staleTmp of plan.cleanup) {
    await rm(join(paths.generationsDir, staleTmp), { recursive: true, force: true });
  }

  const tempDir = join(paths.generationsDir, plan.temporary);
  const finalDir = join(paths.generationsDir, String(plan.next));
  await mkdir(tempDir, { recursive: true });

  let copiedPackageJson = false;
  if (active !== undefined) {
    const activeDir = join(paths.generationsDir, String(active));
    const activePkg = join(activeDir, "package.json");
    const activeLock = join(activeDir, "package-lock.json");
    if (await exists(activePkg)) {
      await copyFile(activePkg, join(tempDir, "package.json"));
      copiedPackageJson = true;
    }
    if (await exists(activeLock)) {
      await copyFile(activeLock, join(tempDir, "package-lock.json"));
    }
  }
  if (!copiedPackageJson) {
    await writeFileAtomic(join(tempDir, "package.json"), EMPTY_PACKAGE_JSON);
  }

  return {
    generation: plan.next,
    tempDir,
    finalDir,
    previous: active,
  };
};

/** Removes an uncommitted staging directory without touching any committed generation. */
export const removeStagedGeneration = async (tempDir: string): Promise<void> => {
  await rm(tempDir, { recursive: true, force: true });
};

/** Atomically replaces `addons/current` to point to `generation`. */
export const switchCurrentPointer = async (
  currentPointer: string,
  generation: number,
): Promise<void> => {
  await writeFileAtomic(currentPointer, `${generation}\n`);
};

/**
 * Commits a staged generation: writes `state-before.json` into the previous generation (when any),
 * renames `<n>.tmp` to `<n>` (idempotently), and atomically updates `addons/current` (D1, REQ-INST-04/11).
 */
export const commitStagedGeneration = async (
  paths: Pick<GenerationPaths, "currentPointer" | "generationsDir">,
  input: {
    readonly generation: number;
    readonly tempDir: string;
    readonly finalDir: string;
    readonly previous: number | undefined;
    readonly previousStateJson?: string;
  },
): Promise<void> => {
  if (input.previous !== undefined && input.previousStateJson !== undefined) {
    const prevDir = join(paths.generationsDir, String(input.previous));
    if (await exists(prevDir)) {
      await writeFileAtomic(join(prevDir, "state-before.json"), input.previousStateJson);
    }
  }
  if (await exists(input.tempDir)) {
    await rename(input.tempDir, input.finalDir);
  }
  await switchCurrentPointer(paths.currentPointer, input.generation);
};

/** Finds the most recent committed generation older than `active` to use as rollback target (REQ-INST-11). */
export const findRollbackTarget = async (
  generationsDir: string,
  active: number | undefined,
): Promise<RollbackTarget | undefined> => {
  if (active === undefined) return undefined;
  const entries = await listGenerationEntries(generationsDir);
  const older = entries
    .filter((name) => /^(0|[1-9]\d*)$/.test(name))
    .map(Number)
    .filter((n) => Number.isSafeInteger(n) && n < active)
    .sort((a, b) => b - a);
  const candidate = older[0];
  if (candidate === undefined) return undefined;
  const snapshotPath = join(generationsDir, String(candidate), "state-before.json");
  const stateSnapshot = await readFile(snapshotPath, "utf8").catch(() => undefined);
  return { generation: candidate, stateSnapshot };
};

/**
 * Post-commit garbage collection: removes committed generations older than `active` and `previous`
 * only after acquiring an exclusive OS lease on each candidate and re-checking `addons/current`.
 * If the exclusive lease cannot be acquired safely, the generation is retained (D1, REQ-INST-04).
 */
export const collectOldGenerations = async (
  paths: GenerationPaths,
  active: number,
  previous: number | undefined,
  metadata: LockMetadata,
  options: { readonly filesystemSafe?: FilesystemSafetyCheck } = {},
): Promise<readonly number[]> => {
  const entries = await listGenerationEntries(paths.generationsDir);
  const candidates = planGenerationCollection(entries, active, previous, []);
  const removed: number[] = [];

  for (const name of candidates) {
    const gen = Number(name);
    const lockOptions =
      options.filesystemSafe === undefined
        ? { shared: false as const }
        : { shared: false as const, filesystemSafe: options.filesystemSafe };
    const exclusive = await takeLock(
      generationLeasePath(paths.locksDir, gen),
      metadata,
      lockOptions,
    );
    if (exclusive.isErr()) {
      // Active reader holds a shared lease or locking is unavailable: retain generation safely.
      continue;
    }
    const held: HeldLock = exclusive.value;
    try {
      const current = await readCurrentGeneration(paths.currentPointer);
      if (current === gen) continue;
      await rm(join(paths.generationsDir, name), { recursive: true, force: true });
      removed.push(gen);
    } finally {
      await held.release();
    }
  }

  return removed;
};
