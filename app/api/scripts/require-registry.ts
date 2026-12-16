/**
 * Fails fast, before installing or publishing, when the local registry is not running (REQ-DEV-04).
 *
 *   node scripts/require-registry.ts
 *
 * The registry URL comes from MODULAR_CLI_REGISTRY (default http://localhost:48873).
 * Tooling script (imperative shell): not product code, excluded from coverage.
 */
const registry = (process.env["MODULAR_CLI_REGISTRY"] ?? "http://localhost:48873").replace(
  /\/$/,
  "",
);

const reachable = async (): Promise<boolean> => {
  try {
    const response = await fetch(`${registry}/-/ping`, { signal: AbortSignal.timeout(3000) });
    return response.ok;
  } catch {
    return false;
  }
};

if (!(await reachable())) {
  console.error(`error: the local registry is not reachable at ${registry}.`);
  console.error("Start it with: task registry:up   (from the repository root)");
  process.exitCode = 1;
}
