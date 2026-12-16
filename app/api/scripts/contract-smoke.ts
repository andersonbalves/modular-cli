/**
 * Contract smoke (integration): installs the published `-dev` packages from the local registry into a
 * temporary project outside the repository, then type-checks and tests a minimal addon that uses only
 * the public entry points and the testing kit. A second pass removes a public export from the installed
 * SDK and expects the type check to fail, proving the smoke would notice a broken contract.
 *
 * It then runs the compatibility matrix (REQ-TKIT-09): every artifact pinned in `matrix.json` must be
 * on the registry with the pinned integrity, and each pair installs the published host in a disposable
 * prefix, installs the published addon into a disposable home and runs one of its commands. A missing
 * artifact or an offline registry is incomplete evidence: the script exits non-zero.
 *
 *   node scripts/contract-smoke.ts [--matrix <file>]
 *
 * Tooling script (imperative shell): not product code, excluded from coverage.
 */
import { spawnSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  decodeMatrix,
  judgeArtifact,
  judgePair,
  summarize,
  type ArtifactStatus,
  type Packument,
  type Pair,
  type Pin,
} from "./compat-matrix.ts";

const root = resolve(import.meta.dirname, "..");
const fixtureRoot = join(root, "test", "contract-smoke", "fixture");
const registry = (process.env["MODULAR_CLI_REGISTRY"] ?? "http://localhost:48873").replace(
  /\/$/,
  "",
);

const fail = (message: string): never => {
  console.error(`contract-smoke: ${message}`);
  process.exit(1);
};

const matrixFlag = process.argv.indexOf("--matrix");
const matrix = decodeMatrix(
  JSON.parse(
    readFileSync(
      matrixFlag >= 0
        ? resolve(process.argv[matrixFlag + 1] ?? "")
        : join(root, "test", "contract-smoke", "matrix.json"),
      "utf8",
    ),
  ),
);

const statusOf = async (pin: Pin): Promise<ArtifactStatus> => {
  const url = `${registry}/${pin.name.replace("/", "%2f")}`;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (response.status === 404) return judgeArtifact(pin, {});
    return judgeArtifact(pin, response.ok ? ((await response.json()) as Packument) : undefined);
  } catch {
    return judgeArtifact(pin, undefined);
  }
};

const artifacts: Record<string, ArtifactStatus> = Object.fromEntries(
  await Promise.all(
    Object.entries(matrix.artifacts).map(async ([key, pin]) => [key, await statusOf(pin)] as const),
  ),
);
const identify = (key: string) => ({ ...matrix.artifacts[key]!, status: artifacts[key]! });

const report = (pairs: readonly object[], status: string): void => {
  console.log(
    JSON.stringify(
      {
        registry,
        status,
        artifacts: Object.fromEntries(Object.keys(artifacts).map((key) => [key, identify(key)])),
        pairs,
        unsupported: matrix.unsupported,
      },
      null,
      2,
    ),
  );
};

if (artifacts["sdk"] !== "available" || artifacts["tui-components"] !== "available") {
  report(
    matrix.pairs.map((pair) => ({ ...pair, status: "incomplete" })),
    "incomplete",
  );
  fail(`a pinned SDK release cannot be obtained from ${registry} (task registry:up)`);
}

/** A private store and metadata cache keep a stale packument from hiding the version just published. */
const isolated = (dir: string): NodeJS.ProcessEnv => ({
  ...process.env,
  pnpm_config_store_dir: join(dir, ".pnpm-store"),
  pnpm_config_cache_dir: join(dir, ".pnpm-cache"),
});

const run = (command: string, args: string[], cwd: string, quiet = false) =>
  spawnSync(command, args, {
    cwd,
    encoding: "utf8",
    stdio: quiet ? "pipe" : "inherit",
    env: isolated(cwd),
  });

const copyFixtures = (dir: string, target: string): void => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const from = join(dir, entry.name);
    if (entry.isDirectory()) copyFixtures(from, join(target, entry.name));
    else {
      mkdirSync(target, { recursive: true });
      writeFileSync(join(target, entry.name.replace(/\.fixture$/, "")), readFileSync(from));
    }
  }
};

/** Nothing of this machine's npm setup, CLI home or shell reaches the installed host. */
const hostEnvironment = (dir: string): NodeJS.ProcessEnv => ({
  ...Object.fromEntries(
    Object.entries(process.env).filter(
      ([name]) => !/^(npm_|pnpm_|NPM_CONFIG_|MODULAR_CLI_)/i.test(name),
    ),
  ),
  HOME: dir,
  MODULAR_CLI_HOME: join(dir, "cli-home"),
  NPM_CONFIG_USERCONFIG: join(dir, ".npmrc"),
  NPM_CONFIG_CACHE: join(dir, ".npm-cache"),
});

/** Installs the published host and addon in a disposable directory and runs one addon command. */
const execute = (pair: Pair): boolean => {
  const host = matrix.artifacts[pair.host]!;
  const addon = matrix.artifacts[pair.addon]!;
  const dir = mkdtempSync(join(tmpdir(), "modular-cli-matrix-"));
  try {
    writeFileSync(join(dir, ".npmrc"), `@modular-cli:registry=${registry}/\n`);
    const env = hostEnvironment(dir);
    const step = (command: string, args: readonly string[]): boolean => {
      const result = spawnSync(command, args, {
        cwd: dir,
        env,
        encoding: "utf8",
        timeout: 300_000,
      });
      if (result.status === 0) return true;
      console.error(`contract-smoke: ${pair.direction}: ${args.join(" ")} exited ${result.status}`);
      console.error(`${result.stdout}${result.stderr}`.slice(-2000));
      return false;
    };
    const bin = join(dir, "prefix", "bin", "modular-cli");
    return (
      step("npm", [
        "install",
        "-g",
        `${host.name}@${host.version}`,
        "--prefix",
        join(dir, "prefix"),
        "--ignore-scripts",
        "--no-audit",
        "--no-fund",
        "--loglevel",
        "error",
      ]) &&
      step(bin, ["addon", "install", `${addon.name}@${addon.version}`, "--trust", "--json"]) &&
      step(bin, matrix.probe)
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

const project = mkdtempSync(join(tmpdir(), "modular-cli-contract-smoke-"));
console.log(`contract-smoke: project in ${project}`);

try {
  copyFixtures(fixtureRoot, project);
  writeFileSync(
    join(project, "package.json"),
    `${JSON.stringify(
      {
        name: "contract-smoke-addon",
        private: true,
        type: "module",
        dependencies: {
          "@modular-cli/sdk": matrix.artifacts["sdk"]!.version,
          "@modular-cli/tui-components": matrix.artifacts["tui-components"]!.version,
          ink: "8.0.0",
          react: "19.3.1",
        },
        devDependencies: {
          "@types/node": "^26.6.12",
          "@types/react": "19.3.3",
          typescript: "7.0.2",
          vitest: "5.1.2",
        },
      },
      null,
      2,
    )}\n`,
  );
  writeFileSync(join(project, ".npmrc"), `@modular-cli:registry=${registry}/\n`);
  // The age gate is off because the packages under test were published seconds ago.
  writeFileSync(join(project, "pnpm-workspace.yaml"), "minimumReleaseAge: 0\n");
  writeFileSync(
    join(project, "tsconfig.json"),
    `${JSON.stringify(
      {
        compilerOptions: {
          target: "es2024",
          lib: ["es2024"],
          module: "nodenext",
          moduleResolution: "nodenext",
          strict: true,
          exactOptionalPropertyTypes: true,
          noUncheckedIndexedAccess: true,
          verbatimModuleSyntax: true,
          jsx: "react-jsx",
          noEmit: true,
          skipLibCheck: false,
          types: ["node"],
        },
        include: ["src", "test"],
      },
      null,
      2,
    )}\n`,
  );

  const install = run("pnpm", ["install", "--ignore-workspace", "--no-frozen-lockfile"], project);
  if (install.status !== 0)
    fail("pnpm install from the registry failed (did `task dev:sync-api` run?)");

  // The consumer must hold the published releases, never a link into a workspace.
  for (const key of ["sdk", "tui-components"]) {
    const pin = matrix.artifacts[key]!;
    const installed = realpathSync(join(project, "node_modules", ...pin.name.split("/")));
    const { version } = JSON.parse(readFileSync(join(installed, "package.json"), "utf8")) as {
      version: string;
    };
    if (!installed.startsWith(realpathSync(project)) || version !== pin.version)
      fail(`${pin.name} was not installed from the pinned published release`);
  }

  const typecheck = run("pnpm", ["exec", "tsc", "--noEmit"], project);
  if (typecheck.status !== 0) fail("the addon does not type-check against the published packages");
  const tests = run("pnpm", ["exec", "vitest", "run"], project);
  if (tests.status !== 0) fail("the addon tests fail against the published packages");
  console.log("contract-smoke: ok (type check and tests pass)");

  // Negative pass: break the installed SDK on a private copy (never the shared package store).
  const link = join(project, "node_modules", "@modular-cli", "sdk");
  const real = realpathSync(link);
  rmSync(link, { recursive: true, force: true });
  cpSync(real, link, { recursive: true, dereference: true });
  const declarations = join(link, "dist", "index.d.ts");
  const text = readFileSync(declarations, "utf8");
  const broken = text.replace(/\bdefineAddon\b,?\s*/g, "");
  if (broken === text) fail("the negative pass found no `defineAddon` export to remove");
  writeFileSync(declarations, broken);
  const negative = run("pnpm", ["exec", "tsc", "--noEmit"], project, true);
  if (negative.status === 0) fail("the type check still passes after removing a public export");
  console.log("contract-smoke: ok (removing a public export is detected)");
} finally {
  rmSync(project, { recursive: true, force: true });
}

const pairs = matrix.pairs.map((pair) => {
  const runnable = artifacts[pair.host] === "available" && artifacts[pair.addon] === "available";
  const status = judgePair(pair, artifacts, runnable ? execute(pair) : undefined);
  return { ...pair, host: identify(pair.host), addon: identify(pair.addon), status };
});
const outcome = summarize(
  artifacts,
  pairs.map((pair) => pair.status),
);
report(pairs, outcome);
if (outcome !== "passed") fail(`the compatibility matrix is ${outcome}`);
console.log("contract-smoke: ok (compatibility matrix passed)");
