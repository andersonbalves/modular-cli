import { resolve } from "node:path";
import { captureExamples } from "../application/documentation/flows/capture-examples/capture-examples.flow.ts";

const args = process.argv.slice(2);
const mode = args.shift();
let revision: string | null = null;
if (args[0] === "--revision" && args.length === 2) revision = args[1] ?? null;
else if (args.length > 0)
  throw new Error(
    "usage: capture.ts verify [--revision REV] | capture.ts capture | capture.ts build | capture.ts prepare",
  );
if (mode !== "verify" && mode !== "capture" && mode !== "build" && mode !== "prepare")
  throw new Error(
    "usage: capture.ts verify [--revision REV] | capture.ts capture | capture.ts build | capture.ts prepare",
  );
if (mode !== "verify" && revision !== null)
  throw new Error("capture uses working sources; --revision is only supported by verify");
const repository = resolve(import.meta.dirname, "../../../..");
const basePath = process.env.DOCS_BASE_PATH ?? "";
if (basePath !== "" && !/^\/[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*$/.test(basePath))
  throw new Error("DOCS_BASE_PATH must be empty or a slash-prefixed path without a trailing slash");
const controller = new AbortController();
const interrupt = () => controller.abort();
process.once("SIGINT", interrupt);
process.once("SIGTERM", interrupt);
try {
  const scenarios = await captureExamples({
    repository,
    revision: mode === "verify" ? (revision ?? "HEAD") : null,
    output: mode === "capture" ? resolve(repository, "app/docs/generated") : null,
    siteOutput: mode === "build" ? resolve(repository, "app/docs/out") : null,
    developmentOutput: mode === "prepare" ? resolve(repository, "app/docs/generated") : null,
    basePath,
    signal: controller.signal,
  });
  process.stdout.write(`Validated: ${scenarios.join(", ")}\n`);
} catch (error) {
  process.stderr.write(
    `${error instanceof Error ? error.message : "documentation capture failed"}\n`,
  );
  process.exitCode = controller.signal.aborted ? 130 : 1;
} finally {
  process.removeListener("SIGINT", interrupt);
  process.removeListener("SIGTERM", interrupt);
}
