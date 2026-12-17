/**
 * Replay tooling: `node experimental/replay/run.ts <fixture.json>`, after `pnpm run build`.
 * Prints one JSON report on stdout and exits 0 for a match, 1 for an invalid fixture or drift.
 */
import { readFile } from "node:fs/promises";
import { replay } from "./replay.ts";

const main = async (path: string | undefined): Promise<number> => {
  let raw: unknown;
  try {
    raw = JSON.parse(await readFile(path!, "utf8"));
  } catch {
    // The reason of a read or parse failure may quote the file, so it is not printed.
    process.stdout.write(`${JSON.stringify({ status: "invalid", path: "$" })}\n`);
    return 1;
  }
  const report = await replay(raw);
  if (report.kind === "invalid") {
    const { path: field, reason } = report;
    process.stdout.write(`${JSON.stringify({ status: "invalid", path: field, reason })}\n`);
    return 1;
  }
  const { comparison } = report;
  const output =
    comparison.kind === "match"
      ? { status: "match" }
      : { status: "divergence", index: comparison.index, path: comparison.path };
  process.stdout.write(`${JSON.stringify(output)}\n`);
  return comparison.kind === "match" ? 0 : 1;
};

process.exitCode = await main(process.argv[2]);
