/**
 * Replays the installation pilot over memory ports only (REQ-REPLAY-01). Flow: `replay.flow.mmd`. The
 * engine decisions are the built ones; every port is synthetic and none can reach a live adapter.
 */
import { join, relative } from "node:path";
import { homePathsOf } from "@modular-cli/engine";
import { err, ok, okAsync, type CliError, type Result } from "@modular-cli/sdk";
import { createPreparedHandleManager } from "../../packages/engine/dist/application/addons/addon-admin.js";
import { compare, type Comparison, type EffectRequest, type Observation } from "./compare.ts";
import { decodeFixture, type EffectName, type Fixture, type FixtureRejection } from "./fixture.ts";
import { sequence } from "./sequence.ts";
import { syntheticPolicy } from "./synthetic-policy.ts";

export interface Replayed {
  readonly kind: "replayed";
  readonly observation: Observation;
  readonly comparison: Comparison;
}

export type ReplayReport = Replayed | FixtureRejection;

type Runtime = Parameters<ReturnType<typeof createPreparedHandleManager>["createPort"]>[2];

const PATHS = homePathsOf("/replay-home");

const exhausted = (): never => {
  throw new Error("The fixture has no response for this request.");
};

/** Plain JSON, so observations compare as the fixture wrote them (no `undefined`, no prototypes). */
const plain = (value: unknown): unknown => JSON.parse(JSON.stringify(value));

const homePath = (path: string): string => relative(PATHS.root, path).replaceAll("\\", "/");

const generationIn = (dir: string): number => Number.parseInt(dir.split(/[\\/]/).at(-1)!, 10);

const memoryPorts = (fixture: Fixture) => {
  const requested: EffectRequest[] = [];
  const clock = sequence(fixture.clock);
  const ids = sequence(fixture.ids);

  /** Records the request and serves the response queued at the same position. */
  const request = (effect: EffectName, input: unknown): Record<string, unknown> => {
    const queued = fixture.effects[requested.length];
    requested.push({ effect, input: plain(input) });
    return queued?.effect === effect ? queued.response : exhausted();
  };
  const outcome = <T>(response: Record<string, unknown>, value: () => T): Result<T, CliError> => {
    const failure = response["error"] as { category: CliError["category"]; code: string };
    return failure === undefined
      ? ok(value())
      : err({
          _tag: "CliError",
          category: failure.category,
          code: failure.code,
          message: "Falha sintética.",
          recoverable: false,
        } as CliError);
  };

  const runtime: Runtime = {
    home: {
      paths: PATHS,
      ensure: () => exhausted(),
      fileMode: () => exhausted(),
      writeAtomic: () => exhausted(),
      readText: (path) => {
        const { json } = request("home.readText", { path: homePath(path) });
        const text = json === null ? undefined : JSON.stringify(json);
        return okAsync(text);
      },
    },
    policy: syntheticPolicy,
    cliVersion: "0.1.0",
    hostSdkVersion: "0.1.0",
    now: () => clock.next() ?? exhausted(),
    lockMetadata: (command) => ({
      pid: 0,
      hostname: "replay",
      startedAt: "1970-01-01T00:00:00.000Z",
      command,
    }),
    getStore: async () => ({
      lock: async ({ command }) =>
        outcome(request("lock.acquire", { command }), () => ({
          release: async () => void request("lock.release", {}),
        })),
      recover: async () => outcome(request("journal.recover", {}), () => ({ recovered: false })),
      stage: async () => {
        const { previous } = request("generation.stage", {});
        const generation = ids.next() ?? exhausted();
        const finalDir = join(PATHS.generationsDir, String(generation));
        return {
          generation,
          tempDir: `${finalDir}.tmp`,
          finalDir,
          previous: (previous as number | null) ?? undefined,
        };
      },
      discard: async (dir) => void request("generation.discard", { generation: generationIn(dir) }),
      commit: async (journal) => void request("journal.commit", journal),
      collect: async (current, previous) =>
        request("generation.collect", { current, previous: previous ?? null }),
    }),
    getNpm: async () => ({
      view: async (name, selector) => {
        const response = request("npm.view", { name, selector });
        return outcome(response, () => response["document"]);
      },
      install: async (dir, specs) =>
        outcome(request("npm.install", { generation: generationIn(dir), specs }), () => undefined),
      uninstall: async () => exhausted(),
      rebuild: async (dir, packages) =>
        outcome(
          request("npm.rebuild", { generation: generationIn(dir), packages }),
          () => undefined,
        ),
    }),
    getInspector: async () => ({
      inspect: async ({ packageName }) => {
        const response = request("inspector.inspect", { packageName });
        return outcome(response, () => response["manifest"] as never);
      },
    }),
  };

  const unused = (): Comparison | undefined => {
    const left =
      clock.used() < fixture.clock.length
        ? `clock[${clock.used()}]`
        : ids.used() < fixture.ids.length
          ? `ids[${ids.used()}]`
          : undefined;
    return left === undefined
      ? undefined
      : { kind: "divergence", index: requested.length, path: left };
  };

  return { runtime, requested, unused };
};

/** Decodes and, only for a valid fixture, runs the installation once and compares it. */
export const replay = async (raw: unknown): Promise<ReplayReport> => {
  const decoded = decodeFixture(raw);
  if (decoded.kind === "invalid") return decoded;
  const { fixture } = decoded;
  const { runtime, requested, unused } = memoryPorts(fixture);

  const port = createPreparedHandleManager().createPort("replay", [], runtime);
  const installed = await port.install(fixture.request);
  const result = plain(
    installed.match(
      (view) => ({ ok: view }),
      ({ category, code }) => ({ error: { category, code } }),
    ),
  );
  const observation: Observation = { effects: requested, result };
  const compared = compare({ effects: fixture.effects, result: fixture.result }, observation);
  return {
    kind: "replayed",
    observation,
    comparison: compared.kind === "match" ? (unused() ?? compared) : compared,
  };
};
