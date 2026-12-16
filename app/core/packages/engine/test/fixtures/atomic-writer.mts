// Child process used by the CLI home integration tests: rewrites one file many times.
import { writeFileAtomic } from "../../src/adapters/outbound/filesystem/atomic-write.ts";

const [path, label, countText] = process.argv.slice(2) as [string, string, string];
const pad = "x".repeat(200_000);
for (let index = 0; index < Number(countText); index += 1) {
  await writeFileAtomic(path, JSON.stringify({ writer: label, index, pad }));
}
