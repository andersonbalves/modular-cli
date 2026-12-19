/**
 * Development links (REQ-DEV-11, ADR 0017): point `app/core` and `app/addons-examples` at the local
 * `app/api` packages so an edit there shows up without publishing, and put everything back.
 *
 *   node scripts/dev-link.ts link | unlink | status [--root <repo>] [--pnpm <command>]
 *
 * Linking adds a marker-delimited `overrides` block to each consumer's `pnpm-workspace.yaml`, saves
 * the lockfile under the git-ignored `.user/dev-link/` and records the state in `.user/dev-link.json`
 * together with the hash of the lockfile the link install wrote. Unlinking removes only that block,
 * restores the saved lockfile and installs with it frozen; it refuses when the lockfile changed
 * since linking. The state is what `check-project-refs` reads to turn the link into a warning, and
 * the commit and push hooks refuse it regardless (REQ-GATE-19). Tooling script, not product code.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

export const LINKED_PACKAGES = ["sdk", "ui-core", "tui-components", "agent-client"] as const;
export const CONSUMERS = ["app/core", "app/addons-examples"] as const;
const API = "app/api/packages";
const START = "# >>> modular-cli dev-link (task dev:link; never commit this block)";
const END = "# <<< modular-cli dev-link";

interface ProjectState {
  /** Hash of the lockfile written by the link install; unlinking refuses when it no longer matches. */
  readonly lockHash: string;
  /** Where the lockfile from before linking was saved, relative to the repository root. */
  readonly lockSaved: string;
}

export interface LinkState {
  readonly version: 1;
  readonly packages: string[];
  readonly projects: Record<string, ProjectState>;
}

const sha256 = (text: Buffer | string): string => createHash("sha256").update(text).digest("hex");
const toPosix = (path: string): string => path.split("\\").join("/");

/** Pure: the block linking adds, with each target relative to the consumer project. */
export const linkBlock = (project: string): string =>
  [
    START,
    "overrides:",
    ...LINKED_PACKAGES.map(
      (name) =>
        `  "@modular-cli/${name}": link:${toPosix(relative(project, `${API}/${name}`))}`,
    ),
    END,
  ].join("\n");

/** Pure: the workspace file with the block appended; a file that already has `overrides:` cannot take it. */
export const addBlock = (workspace: string, project: string): string => {
  if (workspace.includes(START)) return workspace;
  if (/^overrides:/mu.test(workspace)) {
    throw new Error(
      `${project}/pnpm-workspace.yaml already has an "overrides:" section; link by hand or move it`,
    );
  }
  return `${workspace}${workspace.endsWith("\n") ? "" : "\n"}\n${linkBlock(project)}\n`;
};

/** Pure: the workspace file without the block (and the blank line that separated it). */
export const removeBlock = (workspace: string): string => {
  const start = workspace.indexOf(START);
  if (start < 0) return workspace;
  const end = workspace.indexOf(END, start);
  const after = end < 0 ? workspace.length : end + END.length + 1;
  const before = workspace.slice(0, start);
  return (before.endsWith("\n\n") ? before.slice(0, -1) : before) + workspace.slice(after);
};

interface Options {
  readonly root: string;
  readonly pnpm: string;
}

const statePath = (root: string): string => join(root, ".user", "dev-link.json");
const savedDir = (project: string): string => join(".user", "dev-link", project.replaceAll("/", "-"));

export const readState = (root: string): LinkState | undefined =>
  existsSync(statePath(root))
    ? (JSON.parse(readFileSync(statePath(root), "utf8")) as LinkState)
    : undefined;

const writeState = (root: string, state: LinkState): void => {
  mkdirSync(dirname(statePath(root)), { recursive: true });
  writeFileSync(statePath(root), `${JSON.stringify(state, null, 2)}\n`);
};

const install = (options: Options, project: string, frozen: boolean): void => {
  const result = spawnSync(
    options.pnpm,
    ["--dir", join(options.root, project), "install", frozen ? "--frozen-lockfile" : "--no-frozen-lockfile"],
    { stdio: "inherit" },
  );
  if (result.status !== 0) throw new Error(`pnpm install failed in ${project}`);
};

const link = (options: Options): number => {
  const { root } = options;
  const existing = readState(root);
  const projects: Record<string, ProjectState> = { ...existing?.projects };
  for (const project of CONSUMERS) {
    if (project in projects) {
      console.log(`${project}: already linked`);
      continue;
    }
    const workspacePath = join(root, project, "pnpm-workspace.yaml");
    const lockPath = join(root, project, "pnpm-lock.yaml");
    const lockSaved = join(savedDir(project), "pnpm-lock.yaml");
    mkdirSync(join(root, savedDir(project)), { recursive: true });
    copyFileSync(lockPath, join(root, lockSaved));
    writeFileSync(workspacePath, addBlock(readFileSync(workspacePath, "utf8"), project));
    // Recorded before the install, so a failed install is still undone by `unlink`.
    projects[project] = { lockHash: sha256(readFileSync(lockPath)), lockSaved: toPosix(lockSaved) };
    writeState(root, { version: 1, packages: LINKED_PACKAGES.map((n) => `@modular-cli/${n}`), projects });
    install(options, project, false);
    projects[project] = { lockHash: sha256(readFileSync(lockPath)), lockSaved: toPosix(lockSaved) };
    writeState(root, { version: 1, packages: LINKED_PACKAGES.map((n) => `@modular-cli/${n}`), projects });
    console.log(`${project}: linked`);
  }
  console.log("Build app/api (or run `task dev:watch`) so the linked packages have a dist.");
  return 0;
};

const unlink = (options: Options): number => {
  const { root } = options;
  const state = readState(root);
  if (state === undefined) {
    console.log("No development link is active.");
    return 0;
  }
  // Refuse before touching anything when a lockfile changed since linking.
  for (const [project, saved] of Object.entries(state.projects)) {
    const file = join(project, "pnpm-lock.yaml");
    const current = existsSync(join(root, file)) ? sha256(readFileSync(join(root, file))) : "";
    if (current !== saved.lockHash) {
      console.error(
        `CONFLICT/DEV_LINK_STATE_CHANGED: ${toPosix(file)} changed since the link; nothing was touched.\n` +
          "Revert or commit that change by hand, then run the unlink task again.",
      );
      return 1;
    }
  }
  for (const [project, saved] of Object.entries(state.projects)) {
    const workspacePath = join(root, project, "pnpm-workspace.yaml");
    writeFileSync(workspacePath, removeBlock(readFileSync(workspacePath, "utf8")));
    copyFileSync(join(root, saved.lockSaved), join(root, project, "pnpm-lock.yaml"));
    install(options, project, true);
    rmSync(join(root, dirname(saved.lockSaved)), { recursive: true, force: true });
    console.log(`${project}: unlinked`);
  }
  rmSync(join(root, ".user", "dev-link"), { recursive: true, force: true });
  rmSync(statePath(root), { force: true });
  return 0;
};

const status = (options: Options): number => {
  const state = readState(options.root);
  if (state === undefined) {
    console.log("No development link is active.");
    return 0;
  }
  for (const project of Object.keys(state.projects)) {
    console.log(`${project}: linked to ${state.packages.join(", ")}`);
  }
  return 0;
};

const main = (): number => {
  const args = process.argv.slice(2);
  const value = (flag: string, fallback: string): string => {
    const index = args.indexOf(flag);
    return index >= 0 ? (args[index + 1] ?? fallback) : fallback;
  };
  const options: Options = { root: resolve(value("--root", ".")), pnpm: value("--pnpm", "pnpm") };
  const command = args[0];
  try {
    if (command === "link") return link(options);
    if (command === "unlink") return unlink(options);
    if (command === "status") return status(options);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    return 1;
  }
  console.error("usage: node scripts/dev-link.ts link | unlink | status [--root <repo>] [--pnpm <command>]");
  return 2;
};

if (process.argv[1] !== undefined && resolve(process.argv[1]) === import.meta.filename) {
  process.exitCode = main();
}
