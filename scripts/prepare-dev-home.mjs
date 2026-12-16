import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const home = process.argv[2];
if (!home) throw new Error("Expected the development CLI home path");
await mkdir(home, { recursive: true });
try {
  await writeFile(join(home, "config.yaml"), 'devin:\n  baseUrl: "http://localhost:48086"\n', { flag: "wx" });
} catch (error) {
  if (error.code !== "EEXIST") throw error;
}
