#!/usr/bin/env node
import { spawn } from "node:child_process";

let tips;
try { tips = JSON.parse(process.env.MODULAR_CLI_PUSH_TIPS ?? "null"); } catch { tips = null; }
if (!Array.isArray(tips) || !tips.every((tip) => typeof tip === "string" && /^[0-9a-f]{40}(?:[0-9a-f]{24})?$/i.test(tip))) {
  console.error("pre-push: outgoing refs unavailable; reinstall hooks with task setup or run task docs:verify -- --revision HEAD");
  process.exit(1);
}
for (const tip of new Set(tips)) {
  console.error(`Verifying documentation examples for ${tip.slice(0, 12)}...`);
  const status = await new Promise((resolve) => {
    const child = spawn("pnpm", ["--dir", "app/docs", "run", "verify", "--revision", tip], { stdio: "inherit" });
    child.once("error", () => resolve(1));
    child.once("close", (code) => resolve(code ?? 1));
  });
  if (status !== 0) {
    console.error(`Documentation verification failed for ${tip}; reproduce with task docs:verify -- --revision ${tip}`);
    process.exit(typeof status === "number" ? status : 1);
  }
}
