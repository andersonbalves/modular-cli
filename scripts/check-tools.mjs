// Verifies the host tools `task setup` needs, before anything is changed (REQ-DEV-07).
//   node scripts/check-tools.mjs
// Versions of Node.js and pnpm come from app/api/package.json (`engines.node`, `packageManager`);
// the other minimums are the versions this repository was developed and tested with.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

const manifest = JSON.parse(readFileSync(new URL("../app/api/package.json", import.meta.url), "utf8"));
const parse = (text) => (/(\d+)\.(\d+)\.(\d+)/.exec(text) ?? []).slice(1).map(Number);
const atLeast = (found, min) => {
  for (let i = 0; i < 3; i += 1) if ((found[i] ?? 0) !== (min[i] ?? 0)) return (found[i] ?? 0) > (min[i] ?? 0);
  return true;
};

const nodeMin = /(\d+)/.exec(manifest.engines?.node ?? "")?.[1] ?? "0";
const pnpmMin = /pnpm@(\d+\.\d+\.\d+)/.exec(manifest.packageManager ?? "")?.[1] ?? "0.0.0";

const tools = [
  { name: "Node.js", cmd: "node", args: ["--version"], min: `${nodeMin}.0.0` },
  { name: "pnpm", cmd: "pnpm", args: ["--version"], min: pnpmMin },
  { name: "Task", cmd: "task", args: ["--version"], min: "3.40.0", hint: "https://taskfile.dev/installation/" },
  { name: "prek", cmd: "prek", args: ["--version"], min: "0.6.0", hint: "https://prek.j178.dev/installation/" },
  { name: "Docker", cmd: "docker", args: ["--version"], min: "24.0.0" },
  { name: "Docker Compose", cmd: "docker", args: ["compose", "version"], min: "2.20.0" },
];

// Optional tools: reported, never blocking. Each says which task needs it (REQ-DEV-15).
const optional = [
  {
    name: "agg",
    cmd: "agg",
    args: ["--version"],
    task: "docs:gifs",
    hint: "https://github.com/asciinema/agg#installation (tested: 1.9.0)",
  },
];

const problems = tools.flatMap(({ name, cmd, args, min, hint }) => {
  const result = spawnSync(cmd, args, { encoding: "utf8" });
  const suffix = hint ? ` (${hint})` : "";
  if (result.error || result.status !== 0) return [`error: ${name} not found (required: ${min} or newer)${suffix}`];
  const found = parse(`${result.stdout}`);
  return atLeast(found, parse(min))
    ? []
    : [`error: ${name} ${found.join(".")} is too old (required: ${min} or newer)${suffix}`];
});

if (problems.length > 0) {
  console.error(problems.join("\n"));
  console.error("setup stopped before changing anything.");
  process.exit(1);
}
for (const { name, cmd, args, task, hint } of optional) {
  const result = spawnSync(cmd, args, { encoding: "utf8" });
  if (result.error || result.status !== 0)
    console.log(`note: ${name} not found; only \`task ${task}\` needs it. Install: ${hint}`);
}
console.log("tools: ok");
