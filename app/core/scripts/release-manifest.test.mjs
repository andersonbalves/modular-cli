import assert from "node:assert/strict";
import { test } from "node:test";
import { rewriteReleaseManifest } from "./release-manifest.mjs";

test("fixed release version rewrites internal dependencies and runtime packages", () => {
  const input = {
    name: "@modular-cli/cli",
    version: "0.1.0",
    modularCli: { nodeVersion: "26.15.0" },
    dependencies: {
      "@modular-cli/engine": "0.1.0",
      "@modular-cli/sdk": "0.1.0-dev.1",
      ink: "^8.0.0",
    },
    optionalDependencies: { "@modular-cli/runtime-linux-x64": "0.1.0" },
  };
  const output = rewriteReleaseManifest(input, "0.1.0-dev.20261215");
  assert.equal(output.version, "0.1.0-dev.20261215");
  assert.equal(output.modularCli.channel, "dev");
  assert.equal(output.dependencies["@modular-cli/engine"], output.version);
  assert.equal(output.dependencies["@modular-cli/sdk"], "0.1.0-dev.1");
  assert.equal(output.dependencies.ink, "^8.0.0");
  assert.equal(output.optionalDependencies["@modular-cli/runtime-linux-x64"], output.version);
  assert.equal(input.version, "0.1.0");
});
