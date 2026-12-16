/**
 * Bounded domain mutation pilot (REQ-GATE-16).
 *
 *   node scripts/mutation.ts --target <file> --test <file>... [--root <dir>] [--json <file>]
 *                            [--timeout <ms>]
 *
 * Mutates one target at a time in a temporary copy of `packages/` and runs only the given tests.
 * It reports killed, survived, uncovered and timed-out mutants and the elapsed cost; there is no
 * score threshold. A run that crashes is incomplete: it fails and reports no counts.
 * Tooling script (imperative shell): not product code.
 */
import { spawn } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { parseSync } from "oxc-parser";

export interface Mutant {
  readonly line: number;
  readonly description: string;
  readonly start: number;
  readonly end: number;
  readonly replacement: string;
}

const SWAPS: Record<string, string> = {
  "===": "!==",
  "!==": "===",
  "<": "<=",
  "<=": "<",
  ">": ">=",
  ">=": ">",
  "&&": "||",
  "||": "&&",
  "??": "&&",
};

const METHODS: Record<string, string> = { every: "some", some: "every" };

export const mutantsOf = (file: string, source: string): Mutant[] => {
  const lineOf = (offset: number) => source.slice(0, offset).split("\n").length;
  const mutant = (
    start: number,
    end: number,
    replacement: string,
    description: string,
  ): Mutant => ({
    line: lineOf(start),
    start,
    end,
    replacement,
    description,
  });
  const visit = (node: any): Mutant[] => {
    if (Array.isArray(node)) return node.flatMap(visit);
    if (node === null || typeof node !== "object") return [];
    const here: Mutant[] = [];
    const { type, operator, left, right, test, argument, property } = node;
    if (type === "BinaryExpression" || type === "LogicalExpression") {
      const swap = SWAPS[operator as string];
      if (swap !== undefined) {
        const gap = source.slice(left.end, right.start);
        const at = left.end + gap.indexOf(operator);
        here.push(mutant(at, at + operator.length, swap, `${operator} → ${swap}`));
      }
    }
    if (type === "UnaryExpression" && operator === "!") {
      here.push(mutant(node.start, argument.start, "", "remove !"));
    }
    if (type === "Literal" && typeof node.value === "boolean") {
      here.push(
        mutant(node.start, node.end, String(!node.value), `${node.value} → ${!node.value}`),
      );
    }
    if (type === "IfStatement" || type === "ConditionalExpression") {
      for (const value of ["true", "false"]) {
        here.push(mutant(test.start, test.end, value, `condition → ${value}`));
      }
    }
    if (type === "MemberExpression" && METHODS[property?.name] !== undefined) {
      const swap = METHODS[property.name]!;
      here.push(mutant(property.start, property.end, swap, `.${property.name} → .${swap}`));
    }
    return [...here, ...Object.values(node).flatMap(visit)];
  };
  return visit(parseSync(file, source).program);
};

const findPackages = (root: string, dir: string): string[] =>
  !existsSync(join(root, dir))
    ? []
    : readdirSync(join(root, dir), { withFileTypes: true }).flatMap((entry) => {
        if (entry.name === "node_modules" || entry.name === "dist") return [];
        const path = `${dir}/${entry.name}`;
        if (entry.isDirectory()) return findPackages(root, path);
        return entry.name === "package.json" ? [dir] : [];
      });

const PROJECT = resolve(import.meta.dirname, "..");
const require = createRequire(join(PROJECT, "package.json"));
const vitestDir = dirname(require.resolve("vitest/package.json"));

/** A private copy of the sources, sharing only the installed dependencies. */
const isolate = (root: string, tests: readonly string[]): string => {
  const copy = realpathSync(mkdtempSync(join(tmpdir(), "mutation-")));
  cpSync(join(root, "packages"), join(copy, "packages"), {
    recursive: true,
    filter: (path) => !/\/(?:node_modules|dist|coverage)$/.test(path),
  });
  // The package tsconfig files extend the ones at the project root.
  for (const name of readdirSync(root)) {
    if (/^tsconfig.*\.json$/.test(name)) cpSync(join(root, name), join(copy, name));
  }
  symlinkSync(join(PROJECT, "node_modules"), join(copy, "node_modules"));
  const alias: Record<string, string> = {};
  for (const dir of findPackages(root, "packages")) {
    const modules = join(root, dir, "node_modules");
    if (existsSync(modules)) symlinkSync(modules, join(copy, dir, "node_modules"));
    const { name } = JSON.parse(readFileSync(join(root, dir, "package.json"), "utf8")) as {
      name?: string;
    };
    if (name !== undefined) alias[name] = join(copy, dir, "src", "index.ts");
  }
  const config = { resolve: { alias }, test: { include: tests } };
  writeFileSync(
    join(copy, "vitest.mutation.config.mjs"),
    `export default ${JSON.stringify(config)};\n`,
  );
  return copy;
};

type Run = "passed" | "failed" | "timeout" | "crashed";

const runTests = (copy: string, timeoutMs: number, extra: string[] = []): Promise<Run> => {
  const output = join(copy, "result.json");
  rmSync(output, { force: true });
  const child = spawn(
    process.execPath,
    [
      join(vitestDir, "vitest.mjs"),
      "run",
      "--root",
      copy,
      "--config",
      join(copy, "vitest.mutation.config.mjs"),
      "--reporter=json",
      `--outputFile=${output}`,
      ...extra,
    ],
    // Its own process group, so a timeout also ends the workers stuck in a mutant.
    { cwd: copy, stdio: "ignore", detached: true },
  );
  return new Promise((done) => {
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      process.kill(-child.pid!, "SIGKILL");
    }, timeoutMs);
    child.on("close", () => {
      clearTimeout(timer);
      if (timedOut) return done("timeout");
      try {
        const report = JSON.parse(readFileSync(output, "utf8")) as {
          success: boolean;
          numTotalTests: number;
          numFailedTests: number;
          numFailedTestSuites: number;
        };
        if (report.success && report.numTotalTests > 0) return done("passed");
        const failures = report.numFailedTests + report.numFailedTestSuites;
        return done(failures > 0 ? "failed" : "crashed");
      } catch {
        return done("crashed");
      }
    });
  });
};

/** Source offsets of the statements the unmutated tests never execute. */
const uncoveredRanges = (copy: string, target: string, source: string): [number, number][] => {
  const data = JSON.parse(
    readFileSync(join(copy, "coverage", "coverage-final.json"), "utf8"),
  ) as Record<string, { statementMap: Record<string, any>; s: Record<string, number> }>;
  const file = data[join(copy, target)];
  if (file === undefined) throw new Error(`no coverage for ${target}`);
  const lines = source.split("\n");
  const starts = lines.reduce<number[]>(
    (acc, line) => [...acc, acc.at(-1)! + line.length + 1],
    [0],
  );
  // v8 reports `column: null` for "to the end of the line".
  const offset = (point: { line: number; column: number | null }) =>
    starts[point.line - 1]! + (point.column ?? lines[point.line - 1]!.length);
  return Object.entries(file.statementMap)
    .filter(([id]) => file.s[id] === 0)
    .map(([, range]) => [offset(range.start), offset(range.end)]);
};

type Status = "killed" | "survived" | "uncovered" | "timeout";

const options = (name: string): string[] =>
  process.argv.flatMap((arg, index) => (arg === name ? [process.argv[index + 1] ?? ""] : []));

const main = async (): Promise<number> => {
  const started = performance.now();
  const root = resolve(options("--root")[0] ?? ".");
  const target = options("--target")[0];
  const tests = options("--test");
  if (target === undefined || tests.length === 0) {
    console.error("usage: mutation.ts --target <file> --test <file>... [--root <dir>]");
    return 2;
  }
  const timeoutMs = Number(options("--timeout")[0] ?? 30_000);
  const json = options("--json")[0];
  const vitest = (
    JSON.parse(readFileSync(join(vitestDir, "package.json"), "utf8")) as {
      version: string;
    }
  ).version;
  const outcomes: { line: number; description: string; status: Status }[] = [];
  const finish = (complete: boolean, reason?: string): number => {
    const counts: Record<string, number> = {};
    if (complete) {
      for (const status of ["killed", "survived", "uncovered", "timeout"] as const) {
        counts[status] = outcomes.filter((outcome) => outcome.status === status).length;
      }
    }
    const elapsedMs = Math.round(performance.now() - started);
    const scope = { target, tests, vitest, node: process.version, timeoutMs };
    const report = { complete, counts, mutants: outcomes, elapsedMs, scope };
    if (json !== undefined) writeFileSync(json, `${JSON.stringify(report, null, 2)}\n`);
    for (const outcome of outcomes) {
      console.log(`${outcome.status} ${target}:${outcome.line} ${outcome.description}`);
    }
    const summary = complete
      ? Object.entries(counts)
          .map(([status, n]) => `${n} ${status}`)
          .join(", ")
      : `incomplete (${reason})`;
    console.log(`mutation: ${summary}; ${(elapsedMs / 1000).toFixed(1)} s`);
    return complete ? 0 : 1;
  };

  const copy = isolate(root, tests);
  try {
    const file = join(copy, target);
    const source = readFileSync(file, "utf8");
    const baseline = await runTests(copy, timeoutMs, [
      "--coverage.enabled",
      "--coverage.provider=v8",
      "--coverage.reporter=json",
      `--coverage.include=${target}`,
    ]);
    if (baseline !== "passed") return finish(false, `the unmutated tests ${baseline}`);
    const uncovered = uncoveredRanges(copy, target, source);

    for (const mutant of mutantsOf(target, source)) {
      const record = (status: Status) =>
        outcomes.push({ line: mutant.line, description: mutant.description, status });
      if (uncovered.some(([from, to]) => mutant.start >= from && mutant.end <= to)) {
        record("uncovered");
        continue;
      }
      writeFileSync(
        file,
        source.slice(0, mutant.start) + mutant.replacement + source.slice(mutant.end),
      );
      const run = await runTests(copy, timeoutMs);
      writeFileSync(file, source);
      if (run === "crashed") {
        return finish(false, `crashed at ${target}:${mutant.line} ${mutant.description}`);
      }
      record(run === "passed" ? "survived" : run === "failed" ? "killed" : "timeout");
    }
    return finish(true);
  } catch (cause) {
    return finish(false, cause instanceof Error ? cause.message : String(cause));
  } finally {
    rmSync(copy, { recursive: true, force: true });
  }
};

if (import.meta.main) process.exitCode = await main();
