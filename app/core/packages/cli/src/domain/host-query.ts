import type { HostQuery } from "@modular-cli/module-api";

export type HostQueryRoute =
  | { readonly kind: "other" }
  | { readonly kind: "query"; readonly query: HostQuery }
  | { readonly kind: "usage-error"; readonly message: string };

const HELP = new Set(["-h", "--help"]);

/**
 * Argv, without the global flags, that names a read-only host query (REQ-DIAG-01, 02). These are
 * answered before the boot, which would create directories and rebuild the cache. The launcher
 * repeats the first two tokens' test (`version-guard.cjs`, `launcher-bootstrap.cjs`).
 */
export const hostQueryOf = (rest: readonly string[]): HostQueryRoute => {
  const [root, verb, ...args] = rest;
  if (root !== "self" || args.some((arg) => HELP.has(arg))) return { kind: "other" };
  if (verb !== "doctor" && verb !== "commands" && verb !== "describe") return { kind: "other" };
  const option = args.find((arg) => arg.startsWith("-"));
  if (option !== undefined) {
    return { kind: "usage-error", message: `Opção desconhecida '${option}'.` };
  }
  if (verb === "describe") {
    return args.length === 0
      ? { kind: "usage-error", message: "Informe o caminho do comando." }
      : { kind: "query", query: { kind: "describe", path: args } };
  }
  return args.length === 0
    ? { kind: "query", query: { kind: verb } }
    : { kind: "usage-error", message: "Argumentos demais." };
};
