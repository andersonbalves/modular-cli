#!/usr/bin/env node
// Git sends every pre-push update on stdin; prek itself currently exposes only the first one.
import { readFileSync } from "node:fs";
import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);
const input = readFileSync(0, "utf8");
if (Buffer.byteLength(input) > 1024 * 1024) { console.error("pre-push: too many ref updates"); process.exit(1); }
const tips = new Set();
for (const line of input.split("\n")) {
  if (!line) continue;
  const fields = line.trim().split(/\s+/);
  if (fields.length !== 4 || !/^[0-9a-f]{40}(?:[0-9a-f]{24})?$/i.test(fields[1]) || !/^[0-9a-f]{40}(?:[0-9a-f]{24})?$/i.test(fields[3])) {
    console.error("pre-push: invalid ref update supplied by Git"); process.exit(1);
  }
  const object = fields[1];
  if (/^0+$/.test(object)) continue;
  let commit;
  try { commit = (await run("git", ["rev-parse", "--verify", "--end-of-options", `${object}^{commit}`], { timeout: 30000 })).stdout.trim(); }
  catch { console.error(`pre-push: cannot resolve outgoing object ${object} to a commit`); process.exit(1); }
  if (!/^[0-9a-f]{40}(?:[0-9a-f]{24})?$/i.test(commit)) { console.error(`pre-push: cannot resolve outgoing object ${object} to a commit`); process.exit(1); }
  tips.add(commit);
}
const child = spawn("prek", process.argv.slice(2), { stdio: ["pipe", "inherit", "inherit"], env: { ...process.env, MODULAR_CLI_PUSH_TIPS: JSON.stringify([...tips]) } });
child.stdin.on("error", () => {});
child.stdin.end(input);
child.once("error", (error) => { console.error(`pre-push: unable to run prek: ${error.message}`); process.exitCode = 1; });
child.once("close", (code) => { process.exitCode = code ?? 1; });
