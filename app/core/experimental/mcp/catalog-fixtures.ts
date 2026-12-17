/** Synthetic catalog entries, shaped as the host query returns them. */
export const entry = (path: readonly string[], over: Record<string, unknown> = {}) => ({
  path,
  summary: "Consulta",
  origin: { kind: "host", addonId: "self", packageName: "@modular-cli/self-manager" },
  arguments: [],
  options: [],
  outputs: path[1] === "describe" ? "command" : "catalog",
  requirements: { auth: false, env: [] },
  effects: "read-only",
  ...over,
});

export const catalog = (commands: readonly unknown[] = hostCommands()) => ({
  catalogVersion: 1,
  partial: false,
  commands,
  diagnostics: [],
});

export const hostCommands = () => [entry(["self", "commands"]), entry(["self", "describe"])];
