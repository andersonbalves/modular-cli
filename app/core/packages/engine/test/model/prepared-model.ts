import { isDeepStrictEqual } from "node:util";
import type { CliError, Result } from "@modular-cli/sdk";
import fc from "fast-check";
import { OWNERS, type Observation, type Owner, type PreparedSystem } from "./prepared-system.js";

/**
 * Independent model of prepared operations (REQ-GATE-15, REQ-MOD-05/06): who owns each handle,
 * whether it is still open and which generation is committed. Invariant IDs:
 *   INV-LOCK     the `addons` lock is held exactly while a handle is open
 *   INV-STAGING  one staging directory per open handle, none otherwise
 *   INV-COMMIT   only a successful commit moves the active generation
 *   INV-HANDLE   each operation returns the code the ownership rules require
 */
export interface Model {
  generation: number | undefined;
  handles: { owner: Owner; open: boolean }[];
}

export const initialModel = (): Model => ({ generation: undefined, handles: [] });

const openCount = (model: Model): number => model.handles.filter((handle) => handle.open).length;

const expected = (model: Model): Observation => ({
  lock: openCount(model) > 0 ? "held" : "free",
  staging: openCount(model),
  generation: model.generation,
});

const fail = (invariant: string, actual: unknown, wanted: unknown): never => {
  throw new Error(`${invariant}: ${JSON.stringify(actual)} != ${JSON.stringify(wanted)}`);
};

const codeOf = (result: Result<unknown, CliError>): string =>
  result.isOk() ? "ok" : result.error.code;

const check = (invariant: string, actual: unknown, wanted: unknown): void => {
  if (!isDeepStrictEqual(actual, wanted)) fail(invariant, actual, wanted);
};

const verify = async (model: Model, system: PreparedSystem): Promise<void> => {
  const actual = await system.observe();
  const wanted = expected(model);
  check("INV-LOCK", actual.lock, wanted.lock);
  check("INV-STAGING", actual.staging, wanted.staging);
  check("INV-COMMIT", actual.generation, wanted.generation);
};

const CONSENT = { trust: true, grantEnv: ["TOKEN"] };

type Command = fc.AsyncCommand<Model, PreparedSystem>;

const command = (
  name: string,
  run: Command["run"],
  precondition: (model: Model) => boolean = () => true,
): Command => ({
  check: (model) => precondition(model),
  run: async (model, system) => {
    await run(model, system);
    await verify(model, system);
  },
  toString: () => name,
});

const prepare = (owner: Owner, fault: "none" | "npm" | "setup"): Command =>
  command(`prepare(${owner},${fault})`, async (model, system) => {
    const busy = openCount(model) > 0;
    system.faults.npmInstall = fault === "npm";
    system.faults.loadAbort = fault === "setup";
    const result = await system.port(owner).prepareInstall({ spec: "@community/demo" });
    system.faults.npmInstall = false;
    system.faults.loadAbort = false;
    const wanted =
      fault === "setup"
        ? "UNEXPECTED_FAILURE"
        : busy
          ? "OPERATION_IN_PROGRESS"
          : fault === "npm"
            ? "NPM_FAILED"
            : "ok";
    check("INV-HANDLE", codeOf(result), wanted);
    if (result.isOk()) {
      system.handles.push(result.value);
      model.handles.push({ owner, open: true });
    }
  });

/** Commands address an existing handle by any natural number, so shrinking keeps them valid. */
const indexOf = (model: Model, pick: number): number => pick % model.handles.length;
const hasHandle = (model: Model): boolean => model.handles.length > 0;

const commit = (owner: Owner, pick: number, fault: "none" | "refused" | "loader"): Command =>
  command(
    `commit(${owner},#${pick},${fault})`,
    async (model, system) => {
      const index = indexOf(model, pick);
      const handle = model.handles[index]!;
      const allowed = handle.owner === owner && handle.open;
      system.faults.loadCommit = fault === "loader";
      const result = await system
        .port(owner)
        .commit(system.handles[index]!, fault === "refused" ? {} : CONSENT);
      system.faults.loadCommit = false;
      const wanted = !allowed
        ? "INVALID_PREPARED_OPERATION"
        : { none: "ok", refused: "CONSENT_REQUIRED", loader: "UNEXPECTED_FAILURE" }[fault];
      check("INV-HANDLE", codeOf(result), wanted);
      if (!allowed) return;
      handle.open = false;
      if (fault === "none") model.generation = (model.generation ?? 0) + 1;
    },
    hasHandle,
  );

const abort = (owner: Owner, pick: number): Command =>
  command(
    `abort(${owner},#${pick})`,
    async (model, system) => {
      const index = indexOf(model, pick);
      const handle = model.handles[index]!;
      const foreign = handle.owner !== owner;
      const result = await system.abort(owner, index);
      check("INV-HANDLE", codeOf(result), foreign ? "INVALID_PREPARED_OPERATION" : "ok");
      if (!foreign) handle.open = false;
    },
    hasHandle,
  );

/** Two contenders for one handle: exactly one of them acts on it. */
const race = (pick: number, rival: "commit" | "abort"): Command =>
  command(
    `race(#${pick},commit|${rival})`,
    async (model, system) => {
      const index = indexOf(model, pick);
      const handle = model.handles[index]!;
      const port = system.port(handle.owner);
      const prepared = system.handles[index]!;
      const results = await Promise.all([
        port.commit(prepared, CONSENT),
        rival === "commit" ? port.commit(prepared, CONSENT) : port.abort(prepared),
      ]);
      const invalid = "INVALID_PREPARED_OPERATION";
      const wanted = handle.open
        ? ["ok", rival === "commit" ? invalid : "ok"]
        : [invalid, rival === "commit" ? invalid : "ok"];
      check("INV-HANDLE", results.map(codeOf), wanted);
      if (!handle.open) return;
      handle.open = false;
      model.generation = (model.generation ?? 0) + 1;
    },
    hasHandle,
  );

const cleanup = (owner: Owner): Command =>
  command(`cleanup(${owner})`, async (model, system) => {
    await system.cleanup(owner);
    for (const handle of model.handles) if (handle.owner === owner) handle.open = false;
  });

export const preparedCommands = (replayPath?: string) => {
  const owner = fc.constantFrom(...OWNERS);
  const pick = fc.nat({ max: 3 });
  return fc.commands(
    [
      fc
        .tuple(owner, fc.constantFrom(...(["none", "none", "none", "npm", "setup"] as const)))
        .map(([o, f]) => prepare(o, f)),
      fc
        .tuple(
          owner,
          pick,
          fc.constantFrom(...(["none", "none", "none", "refused", "loader"] as const)),
        )
        .map(([o, i, f]) => commit(o, i, f)),
      fc.tuple(owner, pick).map(([o, i]) => abort(o, i)),
      fc
        .tuple(pick, fc.constantFrom("commit" as const, "abort" as const))
        .map(([i, r]) => race(i, r)),
      owner.map(cleanup),
    ],
    // "max" keeps sequences long enough to reach commits, contention and repeated finalization.
    { maxCommands: 20, size: "max", ...(replayPath === undefined ? {} : { replayPath }) },
  );
};

export const preparedProperty = (create: () => Promise<PreparedSystem>, replayPath?: string) =>
  fc.asyncProperty(preparedCommands(replayPath), async (commands) => {
    const system = await create();
    try {
      await fc.asyncModelRun(() => ({ model: initialModel(), real: system }), commands);
    } finally {
      await system.dispose();
    }
  });
