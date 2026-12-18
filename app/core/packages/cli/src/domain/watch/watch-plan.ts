import { type CliError, cliError, err, ok, type Result } from "@modular-cli/sdk";
import { dirname, resolve } from "node:path";

/** Facts the shell gathers before the supervisor starts; the plan itself does no I/O. */
export interface WatchFacts {
  /** `process.argv.slice(2)`, whose first element is the leading `--watch`. */
  readonly argv: readonly string[];
  readonly ci: boolean;
  /** Absolute directories named by `MODULAR_CLI_DEV_ADDONS`. */
  readonly developmentDirs: readonly string[];
  /** The parsed `package.json` of each development directory, when it could be read. */
  readonly packageJsons: Readonly<Record<string, unknown>>;
  /** Roots a development entry asks to watch besides the Addon directories (REQ-WATCH-02). */
  readonly extraRoots: readonly string[];
}

export interface WatchPlan {
  /** Absolute roots, without duplicates, in a stable order. */
  readonly roots: readonly string[];
  /** The arguments of the child: the original ones without the leading `--watch`. */
  readonly childArgv: readonly string[];
}

export const WATCH_FLAG = "--watch";

/** Only a leading `--watch` belongs to the Host; elsewhere it is the command's own option (REQ-CMD-11). */
export const isWatchRequest = (argv: readonly string[]): boolean => argv[0] === WATCH_FLAG;

const guardErrors = {
  watchInCi: (): CliError =>
    cliError.validation("WATCH_IN_CI", "--watch não pode ser usado em CI.", {
      hint: "Execute o comando sem --watch.",
    }),
  nothingToWatch: (): CliError =>
    cliError.validation("NOTHING_TO_WATCH", "Não há nenhum diretório de addon para observar.", {
      hint: "Defina MODULAR_CLI_DEV_ADDONS com o diretório do addon em desenvolvimento.",
    }),
} as const;

export const watchErrors = guardErrors;

const exportTarget = (value: unknown): string | undefined => {
  if (typeof value === "string") return value;
  if (typeof value !== "object" || value === null) return undefined;
  const record = value as Record<string, unknown>;
  for (const condition of ["import", "default", "node"]) {
    const found = exportTarget(record[condition]);
    if (found !== undefined) return found;
  }
  return undefined;
};

/** The directory that holds the entry point resolved from `exports["."]` (or `main`), normally `dist`. */
export const entryDirectory = (directory: string, packageJson: unknown): string | undefined => {
  if (typeof packageJson !== "object" || packageJson === null) return undefined;
  const manifest = packageJson as { exports?: unknown; main?: unknown };
  const exportsField = manifest.exports;
  const dot =
    typeof exportsField === "object" && exportsField !== null && "." in exportsField
      ? (exportsField as Record<string, unknown>)["."]
      : exportsField;
  const target =
    exportTarget(dot) ?? (typeof manifest.main === "string" ? manifest.main : undefined);
  return target === undefined ? undefined : dirname(resolve(directory, target));
};

/**
 * Pure (REQ-WATCH-05, REQ-WATCH-02): the guards first, then the roots. Per development directory
 * the roots are its `package.json` and the directory of its entry; extra roots come after.
 */
export const planWatch = (facts: WatchFacts): Result<WatchPlan, CliError> => {
  if (facts.ci) return err(guardErrors.watchInCi());
  const roots = new Set<string>();
  for (const directory of facts.developmentDirs) {
    roots.add(resolve(directory, "package.json"));
    const entry = entryDirectory(directory, facts.packageJsons[directory]);
    if (entry !== undefined) roots.add(entry);
  }
  for (const root of facts.extraRoots) roots.add(root);
  if (facts.developmentDirs.length === 0 && facts.extraRoots.length === 0) {
    return err(guardErrors.nothingToWatch());
  }
  return ok({
    roots: [...roots],
    childArgv: isWatchRequest(facts.argv) ? facts.argv.slice(1) : facts.argv,
  });
};
