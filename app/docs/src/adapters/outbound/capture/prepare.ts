import { spawn, type ChildProcess } from "node:child_process";
import { cp, lstat, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { homedir, platform, tmpdir } from "node:os";
import { dirname, isAbsolute, join, resolve, sep } from "node:path";

/** A single run owns all of its children and temporary files. */
export class CaptureWorkspace {
  readonly root: string;
  readonly snapshot: string;
  private readonly children = new Set<ChildProcess>();
  private stopped = false;
  private disposing: Promise<void> | null = null;
  private readonly controller = new AbortController();
  get signal(): AbortSignal {
    return this.controller.signal;
  }
  private constructor(root: string) {
    this.root = root;
    this.snapshot = join(root, "source");
  }

  static async create(): Promise<CaptureWorkspace> {
    const root = await mkdtemp(join(tmpdir(), "modular-cli-docs-"));
    const workspace = new CaptureWorkspace(root);
    await mkdir(workspace.snapshot);
    return workspace;
  }

  environment(extra: Record<string, string> = {}): NodeJS.ProcessEnv {
    const root = this.root;
    // Only the content-addressed dependency cache is shared; user configuration and credentials are not.
    const store =
      platform() === "darwin"
        ? join(homedir(), "Library/pnpm/store")
        : platform() === "win32"
          ? join(process.env.LOCALAPPDATA ?? homedir(), "pnpm/store")
          : join(process.env.XDG_DATA_HOME ?? join(homedir(), ".local/share"), "pnpm/store");
    return {
      PATH: process.env.PATH ?? "/usr/bin:/bin",
      HOME: join(root, "home"),
      USERPROFILE: join(root, "home"),
      XDG_CONFIG_HOME: join(root, "home", ".config"),
      XDG_CACHE_HOME: join(root, "cache"),
      NPM_CONFIG_USERCONFIG: join(root, "npmrc"),
      NPM_CONFIG_GLOBALCONFIG: join(root, "empty-global-npmrc"),
      // pnpm 12 reads only the pnpm_ prefix; without it the store lands in the temporary HOME.
      pnpm_config_store_dir: store,
      npm_config_store_dir: store,
      npm_config_devdir: join(homedir(), ".cache/node-gyp"),
      COREPACK_HOME: join(homedir(), ".cache/node/corepack"),
      npm_config_fetch_retries: "0",
      npm_config_audit: "false",
      npm_config_fund: "false",
      LANG: "C.UTF-8",
      LC_ALL: "C.UTF-8",
      NODE_ENV: "development",
      ...extra,
    };
  }

  async run(
    command: string,
    args: readonly string[],
    cwd: string,
    stage: string,
    deadlineMs = 300_000,
    maxStdoutBytes: number | null = null,
    extraEnv: Record<string, string> = {},
  ): Promise<string> {
    if (this.stopped) throw new Error(`${stage}: interrupted`);
    return new Promise((resolvePromise, reject) => {
      const child = spawn(command, [...args], {
        cwd,
        env: this.environment(extraEnv),
        stdio: ["ignore", "pipe", "pipe"],
        detached: process.platform !== "win32",
      });
      this.children.add(child);
      let stdout = "";
      let stderr = "";
      let overflow = false;
      let timeout = false;
      child.stdout.on("data", (chunk: Buffer) => {
        if (maxStdoutBytes !== null && Buffer.byteLength(stdout) + chunk.length > maxStdoutBytes) {
          overflow = true;
          this.kill(child);
        } else {
          stdout += chunk.toString("utf8");
          if (maxStdoutBytes === null) stdout = stdout.slice(-8192);
        }
      });
      child.stderr.on("data", (chunk: Buffer) => {
        stderr = (stderr + chunk.toString("utf8")).slice(-8192);
      });
      const timer = setTimeout(() => {
        timeout = true;
        this.kill(child);
      }, deadlineMs);
      child.once("error", (error) => {
        clearTimeout(timer);
        this.children.delete(child);
        reject(new Error(`${stage}: could not start ${command} (${error.message})`));
      });
      child.once("close", (code) => {
        clearTimeout(timer);
        this.children.delete(child);
        if (code === 0 && !timeout && !overflow && !this.stopped) resolvePromise(stdout);
        else {
          let detail = (stdout.slice(-2400) + "\n" + stderr.slice(-1000))
            .slice(-3000)
            .replace(/\x1b\[[0-9;]*m/g, "")
            .replace(/[\x00-\x08\x0b-\x1f\x7f]/g, "");
          for (const [key, value] of Object.entries(process.env)) {
            if (
              /TOKEN|SECRET|PASSWORD|PRIVATE_KEY|CREDENTIAL/i.test(key) &&
              value &&
              value.length >= 4
            )
              detail = detail.split(value).join("[REDACTED]");
          }
          detail = detail
            .replace(
              /(?:npm_[A-Za-z0-9]{10,}|gh[pousr]_[A-Za-z0-9]{10,}|Bearer\s+\S+)/gi,
              "[REDACTED]",
            )
            .split(this.root)
            .join("[temporary workspace]");
          reject(
            new Error(
              `${stage}: ${timeout ? "deadline exceeded" : overflow ? "output limit exceeded" : this.stopped ? "interrupted" : `exit ${code ?? "signal"}`}${detail.trim() ? `\n${detail.trim()}` : ""}\nReproduce with task docs:verify`,
            ),
          );
        }
      });
    });
  }

  private kill(child: ChildProcess): void {
    if (!child.pid) return;
    try {
      if (process.platform === "win32") child.kill("SIGKILL");
      else process.kill(-child.pid, "SIGKILL");
    } catch {
      /* Already exited. */
    }
  }

  interrupt(): void {
    this.stopped = true;
    this.controller.abort();
    for (const child of this.children) this.kill(child);
  }

  dispose(): Promise<void> {
    if (this.disposing === null) this.disposing = this.cleanup();
    return this.disposing;
  }

  private async cleanup(): Promise<void> {
    this.interrupt();
    const children = [...this.children];
    const exits = children.map(
      (child) =>
        new Promise<void>((resolveExit) => {
          if (child.exitCode !== null || child.signalCode !== null) resolveExit();
          else child.once("close", () => resolveExit());
        }),
    );
    for (const child of children) this.kill(child);
    await Promise.all(exits);
    await rm(this.root, { recursive: true, force: true, maxRetries: 5 });
  }

  async initialize(): Promise<void> {
    await mkdir(join(this.root, "home"), { recursive: true });
    await writeFile(
      join(this.root, "npmrc"),
      "registry=https://registry.npmjs.org/\n@modular-cli:registry=http://localhost:48873/\n",
    );
    await writeFile(join(this.root, "empty-global-npmrc"), "");
  }

  /** Snapshot a commit from Git, or copy the current working source including untracked, nonignored files. */
  async copySource(repository: string, revision: string | null): Promise<void> {
    const repo = resolve(repository);
    if (revision !== null) {
      // Resolve exactly one commit before archiving; refuse options and arbitrary ref expressions.
      if (revision.startsWith("-") || /[\x00-\x20]/.test(revision))
        throw new Error("revision: invalid revision");
      const commit = (
        await this.run(
          "git",
          ["rev-parse", "--verify", "--end-of-options", `${revision}^{commit}`],
          repo,
          "resolve revision",
          30_000,
        )
      ).trim();
      if (!/^[0-9a-f]{40,64}$/.test(commit)) throw new Error("revision: unresolved commit");
      const archive = join(this.root, "source.tar");
      await this.run(
        "git",
        ["archive", "--format=tar", `--output=${archive}`, commit],
        repo,
        "archive revision",
        60_000,
      );
      await this.run(
        "tar",
        ["-xf", archive, "-C", this.snapshot],
        this.root,
        "extract revision",
        60_000,
      );
      await rm(archive);
      return;
    }
    const names = await this.run(
      "git",
      ["ls-files", "-z", "--cached", "--others", "--exclude-standard"],
      repo,
      "list working files",
      30_000,
      32 * 1024 * 1024,
    );
    if (names && !names.endsWith("\0")) throw new Error("snapshot: file list exceeds safe limit");
    for (const name of new Set(names.split("\0").filter(Boolean))) {
      const from = resolve(repo, name);
      if (isAbsolute(name) || !from.startsWith(repo + sep))
        throw new Error("snapshot: invalid source path");
      let stat;
      try {
        stat = await lstat(from);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") continue;
        throw error;
      }
      if (!stat.isFile() && !stat.isSymbolicLink())
        throw new Error("snapshot: unsupported source file");
      const to = join(this.snapshot, name);
      await mkdir(dirname(to), { recursive: true });
      await cp(from, to, { dereference: false });
    }
  }

  async buildInputs(): Promise<void> {
    for (const project of ["api", "core", "addons-examples"]) {
      const cwd = join(this.snapshot, "app", project);
      await this.run("pnpm", ["install", "--frozen-lockfile"], cwd, `${project}: install`);
      await this.run("pnpm", ["run", "build"], cwd, `${project}: build`);
    }
    // Make sure the build produced the expected independent CLI and addon inputs.
    await Promise.all([
      readFile(join(this.snapshot, "app/core/packages/cli/dist/index.js")),
      readFile(join(this.snapshot, "app/addons-examples/packages/hello/dist/index.js")),
      readFile(join(this.snapshot, "app/addons-examples/packages/showcase/dist/index.js")),
    ]);
  }
}
