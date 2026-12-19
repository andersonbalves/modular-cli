import { resolve } from "node:path";
import { generateComponentGifs } from "../application/documentation/flows/generate-component-gifs/generate-component-gifs.flow.ts";

const repository = resolve(import.meta.dirname, "../../../..");
const controller = new AbortController();
const interrupt = () => controller.abort();
process.once("SIGINT", interrupt);
process.once("SIGTERM", interrupt);
try {
  const result = await generateComponentGifs({
    repository,
    output: resolve(repository, "docs/media"),
    signal: controller.signal,
  });
  process.stdout.write(
    `GIFs: ${result.components.length} em docs/media (${Math.round(result.bytes / 1024)} KB)\n`,
  );
} catch (error) {
  const message = error instanceof Error ? error.message : "gif generation failed";
  process.stderr.write(`${message}\n`);
  process.exitCode = controller.signal.aborted ? 130 : message.startsWith("agg não") ? 2 : 1;
} finally {
  process.removeListener("SIGINT", interrupt);
  process.removeListener("SIGTERM", interrupt);
}
