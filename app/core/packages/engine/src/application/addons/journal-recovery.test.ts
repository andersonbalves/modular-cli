import { access, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ok } from "@modular-cli/sdk";
import { afterEach, describe, expect, test } from "vitest";
import { CACHE_SCHEMA_VERSION, type ManifestCache } from "../../domain/discovery/cache-entry.js";
import { homePathsOf } from "../../domain/home/cli-home-layout.js";
import { decodeSecrets } from "../../domain/home/decode-secrets.js";
import { testPolicy } from "../../domain/policy/policy-fixtures.js";
import { decodeState, type AddonStateEntry } from "../../domain/home/decode-state.js";
import { createAddonHomeReader } from "../../adapters/outbound/filesystem/addon-home-reader.js";
import { createFsCliHome } from "../../adapters/outbound/filesystem/fs-cli-home.js";
import {
  commitStagedGeneration,
  readCurrentGeneration,
  stageGeneration,
} from "../../adapters/outbound/filesystem/generations-fs.js";
import {
  JOURNAL_SCHEMA_VERSION,
  journalPathOf,
  type CommitJournal,
} from "../../adapters/outbound/filesystem/journal-store.js";
import { createManifestImporter } from "../../adapters/outbound/inspection/manifest-importer.js";
import { writeSecrets } from "../../adapters/outbound/filesystem/secrets-writer.js";
import { boot } from "../boot/boot.flow.js";
import {
  executeJournaledCommit,
  recoverPendingJournal,
  type CommitBoundary,
} from "./journal-recovery.js";

const directories: string[] = [];
const makeTempHome = async () => {
  const root = await mkdtemp(join(tmpdir(), "addon-journal-"));
  directories.push(root);
  const paths = homePathsOf(root);
  await mkdir(paths.addonsDir, { recursive: true });
  await mkdir(paths.generationsDir, { recursive: true });
  await mkdir(paths.locksDir, { recursive: true });
  await mkdir(paths.stateDir, { recursive: true });
  return paths;
};

afterEach(async () => {
  await Promise.all(directories.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

const exists = async (path: string): Promise<boolean> => {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
};

const sampleState: Readonly<Record<string, AddonStateEntry>> = {
  "@acme/skills": {
    enabled: true,
    origin: "registry",
    selector: "^1.0.0",
    installedAt: "2026-01-01T00:00:00.000Z",
    grants: { env: ["TOKEN"], spawn: [] },
  },
};

const sampleCache: ManifestCache = {
  schemaVersion: CACHE_SCHEMA_VERSION,
  cliVersion: "0.1.0",
  entries: {},
};

describe("REQ-INST-04/08/11/12 journal recovery and fail-closed boot", () => {
  test.each<CommitBoundary>([
    "after_journal",
    "after_pointer",
    "after_state",
    "after_cache",
    "after_secrets",
  ])("recovers idempotently from crash at boundary %s", async (crashAt) => {
    const paths = await makeTempHome();
    await writeSecrets(paths.secretsFile, {
      skills: { apiKey: "secret-1" },
      other: { keep: "yes" },
    });

    const staged = await stageGeneration(paths);
    const journal: CommitJournal = {
      schemaVersion: JOURNAL_SCHEMA_VERSION,
      operation: "uninstall",
      kind: "staged",
      targetGeneration: staged.generation,
      desiredState: sampleState,
      desiredCache: sampleCache,
      removeSecrets: ["skills"],
    };

    await expect(
      executeJournaledCommit(paths, journal, {
        onBoundary(boundary) {
          if (boundary === crashAt) throw new Error(`simulated crash at ${boundary}`);
        },
      }),
    ).rejects.toThrow(`simulated crash at ${crashAt}`);

    // Journal file must still exist after crash before delete
    expect(await exists(journalPathOf(paths.locksDir))).toBe(true);
    // Journal must never contain secret values
    const journalContent = await readFile(journalPathOf(paths.locksDir), "utf8");
    expect(journalContent).not.toContain("secret-1");

    // Simulate a recovery that itself crashes mid-way once, then succeeds on retry!
    if (crashAt !== "after_journal") {
      await expect(
        recoverPendingJournal(paths, {
          onBoundary(boundary) {
            if (boundary === "after_state") throw new Error("crash during recovery");
          },
        }),
      ).rejects.toThrow("crash during recovery");
    }

    const recovered = (await recoverPendingJournal(paths))._unsafeUnwrap();
    expect(recovered.recovered).toBe(true);
    expect(await exists(journalPathOf(paths.locksDir))).toBe(false);

    if (crashAt === "after_journal") {
      // Pointer never moved -> uncommitted staging discarded
      expect(recovered.action).toBe("discard");
      expect(await readCurrentGeneration(paths.currentPointer)).toBeUndefined();
      expect(await exists(staged.tempDir)).toBe(false);
      expect(await exists(staged.finalDir)).toBe(false);
    } else {
      // Pointer moved -> all post-pointer writes completed
      expect(recovered.action).toBe("complete");
      expect(await readCurrentGeneration(paths.currentPointer)).toBe(staged.generation);
      const state = decodeState(
        await readFile(paths.addonsStateFile, "utf8"),
        paths.addonsStateFile,
      );
      expect(state.entries["@acme/skills"]?.enabled).toBe(true);
      const secrets = decodeSecrets(
        await readFile(paths.secretsFile, "utf8"),
        paths.secretsFile,
      ).secrets;
      expect(secrets["skills"]).toBeUndefined();
      expect(secrets["other"]).toEqual({ keep: "yes" });
    }

    // Second recovery is a no-op
    const second = (await recoverPendingJournal(paths))._unsafeUnwrap();
    expect(second.recovered).toBe(false);
  });

  test("discarding an interrupted rollback journal never deletes the committed rollback target", async () => {
    const paths = await makeTempHome();
    const g1 = await stageGeneration(paths);
    await commitStagedGeneration(paths, g1);
    const g2 = await stageGeneration(paths);
    await commitStagedGeneration(paths, g2);

    const rollbackJournal: CommitJournal = {
      schemaVersion: JOURNAL_SCHEMA_VERSION,
      operation: "rollback",
      kind: "rollback",
      targetGeneration: 1,
      previousGeneration: 2,
      desiredState: {},
      desiredCache: sampleCache,
      removeSecrets: [],
    };

    await expect(
      executeJournaledCommit(paths, rollbackJournal, {
        onBoundary(boundary) {
          if (boundary === "after_journal") throw new Error("crash before pointer");
        },
      }),
    ).rejects.toThrow("crash before pointer");

    const recovered = (await recoverPendingJournal(paths))._unsafeUnwrap();
    expect(recovered).toEqual({ recovered: true, action: "discard", generation: 1 });
    expect(await readCurrentGeneration(paths.currentPointer)).toBe(2);
    // Generation 1 MUST still exist!
    expect(await exists(join(paths.generationsDir, "1"))).toBe(true);
  });

  test("boot detects a pending journal without writing, suppresses grants and installed commands, and reports recovery required", async () => {
    const paths = await makeTempHome();
    const g1 = await stageGeneration(paths);
    await writeFile(
      join(g1.tempDir, "package.json"),
      JSON.stringify({ name: "modular-cli-addons", dependencies: { "@acme/skills": "1.0.0" } }),
    );
    await writeFile(
      join(g1.tempDir, "package-lock.json"),
      JSON.stringify({
        lockfileVersion: 3,
        packages: {
          "node_modules/@acme/skills": {
            version: "1.0.0",
            resolved: "http://localhost:48873/@acme/skills/-/skills-1.0.0.tgz",
          },
        },
      }),
    );
    await commitStagedGeneration(paths, g1);

    const pendingJournalPath = journalPathOf(paths.locksDir);
    await writeFile(pendingJournalPath, JSON.stringify({ pending: true }), "utf8");
    const priorCache = JSON.stringify({
      version: 1,
      cliVersion: "0.1.0",
      entries: { "@acme/skills": { status: "valid", version: "1.0.0" } },
    });
    await writeFile(paths.manifestCache, priorCache, "utf8");

    const home = createFsCliHome(paths, { now: () => Date.now() });
    const bootResult = await boot(
      {
        policySource: {
          load: () =>
            ok({
              identity: {
                issuer: "http://localhost:48085/default",
                clientId: "modular-cli",
                scopes: ["openid"],
                audiences: ["localhost:48086"],
                browser: "headless",
              },
              telemetry: testPolicy.telemetry,
              modules: [],
              catalog: [],
              trustedRegistries: ["localhost:48873"],
              allowAddonInstall: true,
              allowCommunityAddons: true,
              communityCeiling: { auth: false, env: [], spawn: [] },
            }),
        },
        home,
        addonHome: createAddonHomeReader(home),
        importer: createManifestImporter(),
        builtinManifests: {},
      },
      {
        cliVersion: "0.1.0",
        sdkVersion: "0.1.0",
        platform: process.platform,
        devDirectories: [],
        rebuildCache: false,
      },
    );
    if (bootResult.isErr()) throw new Error(JSON.stringify(bootResult.error));
    const booted = bootResult.value;

    // Journal AND manifest-cache.json were NOT deleted or altered by boot (read-only)
    expect(await readFile(pendingJournalPath, "utf8")).toBe(JSON.stringify({ pending: true }));
    expect(await readFile(paths.manifestCache, "utf8")).toBe(priorCache);
    expect(booted.warnings.some((w) => w.code === "JOURNAL_PENDING_RECOVERY")).toBe(true);
    expect(booted.installedViews).toEqual([]);
    expect(booted.tree).toEqual([]);
  });

  test("journal recovery acquires secrets lock when removeSecrets is non-empty", async () => {
    const { takeResourceLocks } = await import("../../adapters/outbound/filesystem/lock-file.js");
    const paths = await makeTempHome();
    const g1 = await stageGeneration(paths);
    await commitStagedGeneration(paths, g1);
    await writeSecrets(paths.secretsFile, { victim: { token: "x" }, keep: { a: "1" } });

    const journal: CommitJournal = {
      schemaVersion: JOURNAL_SCHEMA_VERSION,
      operation: "uninstall",
      kind: "staged",
      targetGeneration: g1.generation,
      desiredState: {},
      desiredCache: sampleCache,
      removeSecrets: ["victim"],
    };
    await writeFile(journalPathOf(paths.locksDir), JSON.stringify(journal), "utf8");

    const held = (
      await takeResourceLocks(paths.locksDir, ["secrets"], {
        pid: process.pid,
        hostname: "test",
        startedAt: "2026-01-01T00:00:00.000Z",
        command: "config-secret-write",
      })
    )._unsafeUnwrap();
    try {
      const blocked = await recoverPendingJournal(paths);
      expect(blocked.isErr()).toBe(true);
      expect(blocked._unsafeUnwrapErr().code).toBe("OPERATION_IN_PROGRESS");
    } finally {
      await held.release();
    }

    const recovered = (await recoverPendingJournal(paths))._unsafeUnwrap();
    expect(recovered).toEqual({ recovered: true, action: "complete", generation: g1.generation });
    const afterSecrets = decodeSecrets(
      await readFile(paths.secretsFile, "utf8"),
      paths.secretsFile,
    );
    expect(afterSecrets.secrets["victim"]).toBeUndefined();
    expect(afterSecrets.secrets["keep"]).toEqual({ a: "1" });
  });
});
