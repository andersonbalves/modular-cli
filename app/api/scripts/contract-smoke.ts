/**
 * Contract smoke (integration): installs the published `-dev` packages from the local registry into a
 * temporary project outside the repository, then type-checks and tests a minimal addon that uses only
 * the public entry points and the testing kit. A second pass removes a public export from the installed
 * SDK and expects the type check to fail, proving the smoke would notice a broken contract.
 *
 *   task dev:sync-api && node scripts/contract-smoke.ts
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

const root = resolve(import.meta.dirname, "..");
const fixtureRoot = join(root, "test", "contract-smoke", "fixture");
const registry = (process.env["MODULAR_CLI_REGISTRY"] ?? "http://localhost:58873").replace(
  /\/$/,
  "",
);

const fail = (message: string): never => {
  console.error(`contract-smoke: ${message}`);
  process.exit(1);
};

const reachable = await fetch(`${registry}/-/ping`, { signal: AbortSignal.timeout(3000) }).then(
  (response) => response.ok,
  () => false,
);
if (!reachable) fail(`the local registry is not reachable at ${registry} (task registry:up)`);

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
          "@modular-cli/sdk": "dev",
          "@modular-cli/tui-components": "dev",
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
