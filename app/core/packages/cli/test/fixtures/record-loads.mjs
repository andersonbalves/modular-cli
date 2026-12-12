// Preload for the module-load gate: records every module URL the process resolves, and writes the
// list to $RECORD_LOADS_TO when the process exits.
import { registerHooks } from "node:module";
import { writeFileSync } from "node:fs";

const urls = new Set();
registerHooks({
  resolve(specifier, context, nextResolve) {
    const resolved = nextResolve(specifier, context);
    urls.add(resolved.url);
    return resolved;
  },
});
process.on("exit", () => {
  if (process.env.RECORD_LOADS_TO)
    writeFileSync(process.env.RECORD_LOADS_TO, JSON.stringify([...urls]));
});
