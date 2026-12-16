// Preload of the instrumented startup run: counts resolved modules and fs calls of the CLI process.
// Never loaded in timed samples.
import fs from "node:fs";
import { registerHooks, syncBuiltinESMExports } from "node:module";

const report = process.env.BENCH_PROBE_TO;
const write = fs.writeFileSync.bind(fs);
const urls = new Set();
let fsCalls = 0;

const count = (target) => {
  for (const [name, original] of Object.entries(target)) {
    if (typeof original !== "function" || /^[A-Z_]/.test(name)) continue;
    const counted = function (...args) {
      fsCalls += 1;
      return Reflect.apply(original, this, args);
    };
    target[name] = Object.assign(counted, original);
  }
};
count(fs);
count(fs.promises);
syncBuiltinESMExports();

registerHooks({
  resolve(specifier, context, nextResolve) {
    const resolved = nextResolve(specifier, context);
    urls.add(resolved.url);
    return resolved;
  },
});
process.on("exit", () => {
  if (report) write(report, JSON.stringify({ urls: [...urls], fsCalls }));
});
