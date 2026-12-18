import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const acceptanceDir = fileURLToPath(new URL("../", import.meta.url));
const entry = join(acceptanceDir, "support", "modular-cli-test.mjs");
const coreNpmrc = join(acceptanceDir, "..", ".npmrc");
const registry = "http://localhost:48873/";

const root = mkdtempSync(join(tmpdir(), "modular-cli-generated-"));
const home = join(root, "home");
const projectDir = join(root, "meu-addon");

const run = (cmd, args, opts = {}) =>
  execFileSync(cmd, args, {
    encoding: "utf8",
    stdio: "pipe",
    ...opts,
  });

try {
  // 1. Generate project via `init addon`
  const initOut = run(
    process.execPath,
    [
      entry,
      "init",
      "addon",
      projectDir,
      "--id",
      "meu-addon",
      "--package",
      "@modular-cli/generated-demo",
      "--prefix",
      "meuaddon",
      "--json",
    ],
    { env: { ...process.env, MODULAR_CLI_HOME: home, NPM_CONFIG_USERCONFIG: coreNpmrc } },
  );
  const initJson = JSON.parse(initOut);
  assert.equal(initJson.ok, true, `init addon failed: ${initOut}`);

  // Resolve current dev SDK / TUI versions from Verdaccio so npm install uses published dev packages
  const sdkVersion = run("npm", [
    "view",
    "@modular-cli/sdk",
    "dist-tags.dev",
    "--registry",
    registry,
  ]).trim();
  const tuiVersion = run("npm", [
    "view",
    "@modular-cli/tui-components",
    "dist-tags.dev",
    "--registry",
    registry,
  ]).trim();

  // Configure local .npmrc for Verdaccio and pin devDependencies to the published dev tag
  writeFileSync(join(projectDir, ".npmrc"), `@modular-cli:registry=${registry}\n`);
  const pkgPath = join(projectDir, "package.json");
  const pkg = JSON.parse(run("cat", [pkgPath]));
  pkg.devDependencies["@modular-cli/sdk"] = sdkVersion;
  pkg.devDependencies["@modular-cli/tui-components"] = tuiVersion;
  writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);

  // 2. Install deps from Verdaccio, build, typecheck, lint, test
  run("pnpm", ["install", "--no-frozen-lockfile"], { cwd: projectDir, stdio: "inherit" });
  run("pnpm", ["run", "build"], { cwd: projectDir, stdio: "inherit" });
  run("pnpm", ["run", "typecheck"], { cwd: projectDir, stdio: "inherit" });
  run("pnpm", ["run", "lint"], { cwd: projectDir, stdio: "inherit" });
  run("pnpm", ["test"], { cwd: projectDir, stdio: "inherit" });

  // 3. Run generated addon via MODULAR_CLI_DEV_ADDONS
  const runOut = run(process.execPath, [entry, "meuaddon", "hello", "dev", "--json"], {
    env: {
      ...process.env,
      MODULAR_CLI_HOME: home,
      MODULAR_CLI_DEV_ADDONS: projectDir,
    },
  });
  const runJson = JSON.parse(runOut);
  assert.equal(runJson.ok, true, `generated addon failed: ${runOut}`);
  assert.ok(
    String(runJson.data?.message ?? "").includes("Olá, dev!"),
    `unexpected output: ${runOut}`,
  );

  // 4. The human output is the rendered block, and nothing else reaches stdout (REQ-SCAF-04)
  const humanOut = run(process.execPath, [entry, "meuaddon", "hello", "dev"], {
    env: {
      ...process.env,
      MODULAR_CLI_HOME: home,
      MODULAR_CLI_DEV_ADDONS: projectDir,
      NO_COLOR: "1",
    },
  });
  assert.equal(
    humanOut,
    "✔ Sucesso: Olá, dev! (meu-addon)\n",
    `unexpected human output: ${humanOut}`,
  );

  // 5. The watch loop (REQ-SCAF-05): `dev` rebuilds on change and `--watch` reruns the command with the new output.
  const { CI: _ci, ...envWithoutCi } = process.env;
  const dev = spawn("pnpm", ["run", "dev"], { cwd: projectDir, stdio: "ignore", detached: true });
  const watcher = spawn(
    process.execPath,
    [entry, "--watch", "meuaddon", "hello", "dev", "--json"],
    {
      env: { ...envWithoutCi, MODULAR_CLI_HOME: home, MODULAR_CLI_DEV_ADDONS: projectDir },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  let watched = "";
  watcher.stdout.on("data", (chunk) => (watched += chunk));
  const until = async (text) => {
    const deadline = Date.now() + 60_000;
    while (!watched.includes(text) && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    assert.ok(watched.includes(text), `the watch loop never printed ${text}; stdout: ${watched}`);
  };
  try {
    await until("Olá, dev!");
    const greeting = join(projectDir, "src", "domain", "greeting.ts");
    writeFileSync(greeting, readFileSync(greeting, "utf8").replace("Olá,", "Oi,"));
    await until("Oi, dev!");
  } finally {
    watcher.kill("SIGINT");
    process.kill(-dev.pid, "SIGTERM");
  }
  console.log("generated-project test: ok");
} finally {
  rmSync(root, { recursive: true, force: true });
}
