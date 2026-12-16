/**
 * Acceptance executors, side by side (REQ-RUN-02, REQ-PERF-02). Run from `app/core` after
 * `pnpm run build`, with the local services up.
 *
 *   node bench/suite.ts parity [--workers N] [--tags EXPR] [paths relative to acceptance/]
 *   node bench/suite.ts pairs --pairs 20 --workers 1,4 [--clean] [--out file]
 */
import { execFileSync } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { performance } from "node:perf_hooks";
import { parseArgs } from "node:util";
import { readEnvironment } from "./adapters/environment.ts";
import { buildRunner, CORE, execute, type Selection } from "./adapters/runners.ts";
import { compare, type Pair, type Run } from "./domain/comparison.ts";
import { pair } from "./domain/parity.ts";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    pairs: { type: "string", default: "1" },
    workers: { type: "string", default: "1" },
    tags: { type: "string" },
    clean: { type: "boolean", default: false },
    out: { type: "string", default: join(CORE, "bench", "results", "suite.json") },
  },
});
const [mode, ...paths] = positionals;
const selectionOf = (workers: number): Selection => ({
  workers,
  paths,
  ...(values.tags === undefined ? {} : { tags: values.tags }),
});

const parity = async (): Promise<boolean> => {
  buildRunner();
  const selection = selectionOf(Number(values.workers));
  const cucumber = await execute("cucumber", selection);
  const rust = await execute("rust", selection);
  if ([cucumber, rust].some(({ conditions }) => conditions.services !== "up"))
    process.stdout.write("services unavailable: start them with task registry:up and otel:up\n");
  const differences = pair(cucumber.report, rust.report);
  for (const { id, reason } of differences) process.stdout.write(`${id}: ${reason}\n`);
  for (const { report } of [cucumber, rust]) {
    process.stdout.write(`${report.runner}: ${report.cases.length} cases\n`);
    for (const result of report.cases)
      for (const step of result.steps)
        if (step.status === "failed")
          process.stdout.write(`  ${result.id} "${step.text}": ${step.message ?? ""}\n`);
  }
  const complete = [cucumber, rust].every(
    ({ report }) => report.success && report.cases.length > 0,
  );
  process.stdout.write(complete && differences.length === 0 ? "parity: ok\n" : "parity: failed\n");
  return complete && differences.length === 0;
};

const timed = (command: string, args: readonly string[]): number => {
  const started = performance.now();
  execFileSync(command, [...args], { cwd: CORE, stdio: "ignore" });
  return performance.now() - started;
};

/** Removes the build outputs and times both builds, for the cost of a clean CI job. */
const cleanBuild = async () => {
  const dist = ["packages/*/dist", "packages/modules/*/dist", "packages/*/*.tsbuildinfo"];
  execFileSync("sh", ["-c", `rm -rf ${dist.join(" ")}`], { cwd: CORE });
  await rm(join(CORE, "acceptance-rs", "target"), { recursive: true, force: true });
  return {
    productBuildMs: timed("pnpm", ["run", "build"]),
    runnerBuildMs: timed("cargo", [
      "build",
      "--release",
      "--manifest-path",
      "acceptance-rs/Cargo.toml",
    ]),
  };
};

const measure = async (): Promise<boolean> => {
  const clean = values.clean ? await cleanBuild() : undefined;
  if (clean === undefined) buildRunner();
  const out = resolve(values.out);
  await mkdir(dirname(out), { recursive: true });
  const environment = readEnvironment();
  const pairs: Pair[] = [];
  const summarized = ({ report, ...run }: Run) => ({
    ...run,
    success: report.success,
    workers: report.workers,
    totalMs: report.totalMs,
    phases: report.phases.filter(({ phase }) => phase === "setup" || phase === "teardown"),
    cases: report.cases.length,
    failed: report.cases.filter(({ status }) => status !== "passed").map(({ id }) => id),
  });
  const write = async () => {
    const [first] = pairs;
    await writeFile(
      out,
      `${JSON.stringify({
        environment,
        ...(clean === undefined || !first?.cucumber.wallMs || !first.rust.wallMs
          ? {}
          : {
              cleanCi: {
                ...clean,
                cucumberTotalMs: clean.productBuildMs + first.cucumber.wallMs,
                rustTotalMs: clean.productBuildMs + clean.runnerBuildMs + first.rust.wallMs,
              },
            }),
        comparison: compare(pairs),
        pairs: pairs.map(({ first: order, cucumber, rust }) => ({
          first: order,
          cucumber: summarized(cucumber),
          rust: summarized(rust),
        })),
      })}\n`,
    );
  };
  const counts = values.workers.split(",").map(Number);
  for (let round = 0; round < Number(values.pairs); round += 1) {
    for (const workers of counts) {
      // Alternate which executor goes first, so neither always inherits a warm machine.
      const order = round % 2 === 0 ? "cucumber" : "rust";
      const selection = selectionOf(workers);
      const second = order === "cucumber" ? "rust" : "cucumber";
      const runs = {
        [order]: await execute(order, selection),
        [second]: await execute(second, selection),
      } as Record<"cucumber" | "rust", Run>;
      pairs.push({ first: order, ...runs });
      // Written after every pair, so an interrupted measurement keeps what it has.
      await write();
      process.stdout.write(
        `pair ${round + 1} x${workers}: cucumber ${Math.round(runs.cucumber.wallMs)} ms, rust ${Math.round(runs.rust.wallMs)} ms\n`,
      );
    }
  }
  const { invalid } = compare(pairs);
  process.stdout.write(`${out}: ${pairs.length} pairs, ${invalid.length} invalid\n`);
  return invalid.length === 0;
};

if (mode !== "parity" && mode !== "pairs") {
  process.stderr.write("usage: node bench/suite.ts <parity|pairs> [options]\n");
  process.exitCode = 1;
} else if (!(await (mode === "parity" ? parity() : measure()))) process.exitCode = 1;
