const internal = new Set([
  "@modular-cli/engine",
  "@modular-cli/module-api",
  "@modular-cli/addon-manager",
  "@modular-cli/auth-manager",
  "@modular-cli/config-manager",
  "@modular-cli/self-manager",
  "@modular-cli/runtime-linux-x64",
  "@modular-cli/runtime-linux-arm64",
  "@modular-cli/runtime-darwin-arm64",
  "@modular-cli/runtime-darwin-x64",
  "@modular-cli/runtime-win32-x64",
]);

export function rewriteReleaseManifest(manifest, version) {
  const output = { ...manifest, version };
  if (manifest.name === "@modular-cli/cli" && manifest.modularCli)
    output.modularCli = { ...manifest.modularCli, channel: "dev" };
  for (const section of ["dependencies", "optionalDependencies"]) {
    if (manifest[section] === undefined) continue;
    output[section] = Object.fromEntries(
      Object.entries(manifest[section]).map(([name, range]) => [
        name,
        internal.has(name) ? version : range,
      ]),
    );
  }
  return output;
}
