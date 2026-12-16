// Child process that dies mid-write: leaves a partial temporary file next to the target.
import { openSync, writeSync } from "node:fs";
import { tempNameFor } from "../../src/adapters/outbound/filesystem/atomic-write.ts";

const [path] = process.argv.slice(2) as [string];
const fd = openSync(tempNameFor(path, process.pid, "deadbeef"), "wx");
writeSync(fd, '{"partial":');
process.stdout.write("ready\n");
setInterval(() => undefined, 1000);
