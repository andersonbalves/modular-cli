import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, test } from "vitest";

// REQ-WATCH-07 on a real pseudo-terminal (Linux only: the platform verified in design D5).
// A Python `pty` driver runs the supervisor as a terminal session. The first run turns raw mode on, hides the
// cursor and ignores cancellation, so the supervisor has to force it down after 2 seconds; the test then
// checks the line discipline and the cursor the way the user's terminal would see them.

const bin = join(fileURLToPath(new URL("..", import.meta.url)), "dist", "bin.js");

const hasPython = process.platform === "linux" && spawnSync("python3", ["--version"]).status === 0;

const addonSource = (execute: string): string => `export default {
  id: "watched", name: "Watched", version: "1.0.0", apiVersion: 1, description: "temporary",
  commands: [{
    path: ["watched", "tui"], summary: "Owns the terminal",
    loadHeadless: async () => ({ execute: ${execute} }),
  }],
};
`;

/** Takes the terminal like a TUI does, then blocks the event loop so no signal handler runs: only SIGKILL ends it. */
const owningRun = addonSource(`async (_input, context) => {
  process.stdin.setRawMode(true);
  process.stderr.write("\\u001b[?25l");
  context.logger.info("terminal-tomado");
  await new Promise((resolve) => setTimeout(resolve, 100));
  for (;;) {}
}`);

/** The run after the restart: leaves the terminal alone. */
const quietRun = addonSource(`async (_input, context) => {
  context.logger.info("segunda-execucao");
  return { isOk: () => true, isErr: () => false, value: { data: {} } };
}`);

const driver = String.raw`
import json, os, pty, select, signal, sys, termios, time

node, cli, addon, home, new_source = sys.argv[1:6]
env = {"PATH": os.environ["PATH"], "MODULAR_CLI_HOME": home, "MODULAR_CLI_DEV_ADDONS": addon, "TERM": "xterm"}
pid, fd = pty.fork()
if pid == 0:
    os.execve(node, [node, cli, "--watch", "watched", "tui", "--verbose"], env)

buf = b""

def wait_for(marker, seconds=20):
    global buf
    end = time.time() + seconds
    while marker not in buf and time.time() < end:
        ready, _, _ = select.select([fd], [], [], 0.2)
        if ready:
            try:
                data = os.read(fd, 65536)
            except OSError:
                break
            if not data:
                break
            buf += data
    return marker in buf

def canonical_with_echo():
    lflag = termios.tcgetattr(fd)[3]
    return bool(lflag & termios.ICANON) and bool(lflag & termios.ECHO)

result = {}
result["took_terminal"] = wait_for(b"terminal-tomado")
result["raw_while_owned"] = not canonical_with_echo()
with open(os.path.join(addon, "dist", "index.js"), "w") as handle:
    handle.write(new_source)
result["second_run"] = wait_for(b"segunda-execucao", 30)
result["waiting"] = wait_for(b"Aguardando", 30)
time.sleep(0.3)
result["restored_after_restart"] = canonical_with_echo()
result["cursor_shown"] = b"\x1b[?25h" in buf
os.write(fd, b"\x03")
status = None
end = time.time() + 10
while time.time() < end:
    done, raw = os.waitpid(pid, os.WNOHANG)
    if done:
        status = os.waitstatus_to_exitcode(raw)
        break
    time.sleep(0.1)
    wait_for(b"never", 0.1)
if status is None:
    os.kill(pid, signal.SIGKILL)
    os.waitpid(pid, 0)
result["exit_code"] = status
result["restored_at_exit"] = canonical_with_echo()
print("RESULT " + json.dumps(result))
`;

let root: string;
let addon: string;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "modular-cli-watch-tty-"));
  addon = join(root, "addon");
  await mkdir(join(addon, "dist"), { recursive: true });
  await writeFile(
    join(addon, "package.json"),
    JSON.stringify({
      name: "@fixture/watched",
      version: "1.0.0",
      type: "module",
      exports: { ".": "./dist/index.js" },
    }),
  );
  await writeFile(join(addon, "dist", "index.js"), owningRun);
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe.skipIf(!hasPython)("REQ-WATCH-07 terminal restoration on a pseudo-terminal", () => {
  test("a TUI that owns the terminal is forced down on restart and the terminal comes back usable", () => {
    const run = spawnSync(
      "python3",
      ["-I", "-c", driver, process.execPath, bin, addon, join(root, "home"), quietRun],
      { encoding: "utf8", timeout: 60_000 },
    );
    const line = run.stdout.split("\n").find((l) => l.startsWith("RESULT "));
    if (line === undefined) throw new Error(`no result. stdout=${run.stdout} stderr=${run.stderr}`);
    const result = JSON.parse(line.slice("RESULT ".length)) as Record<string, unknown>;

    expect(result).toMatchObject({
      took_terminal: true,
      raw_while_owned: true,
      second_run: true,
      waiting: true,
      restored_after_restart: true,
      cursor_shown: true,
      exit_code: 0,
      restored_at_exit: true,
    });
  }, 90_000);
});
