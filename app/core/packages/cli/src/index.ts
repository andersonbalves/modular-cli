// Public entry of @modular-cli/cli. The binary is `bin.ts`; this entry exists so the acceptance harness
// can run the same CLI with a fixture policy (design D10).
export { createCli, type CliRuntime, type GroupSelectorRequest } from "./bootstrap/create-cli.js";
export { embeddedPolicy, createEmbeddedPolicySource } from "./bootstrap/embedded-policy.js";
export { runProcess, type RunProcessOptions } from "./bootstrap/run-process.js";
export { wire, type ProcessFacts } from "./bootstrap/wire.js";
