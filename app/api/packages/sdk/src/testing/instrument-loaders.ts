import type { CommandDefinition } from "../domain/manifest/command-definition.js";

export type LoaderName = "loadHeadless" | "loadTui";

export interface LoaderCall {
  readonly command: string;
  readonly loader: LoaderName;
  /** `false` when the loader handed back an already materialized value instead of a promise. */
  readonly deferred: boolean;
}

export interface InstrumentedLoaders {
  /** Every call since instrumentation, in order. */
  readonly calls: readonly LoaderCall[];
  /** Puts the original loaders back. */
  readonly restore: () => void;
}

const isThenable = (value: unknown): boolean =>
  typeof (value as { then?: unknown } | null | undefined)?.then === "function";

/**
 * Wraps the loaders on the command objects themselves, so a handler or resolver that reaches its own
 * manifest is observed too. A frozen command keeps its loaders and is only observed where the testing
 * kit calls it. A static `import` of a view by the manifest module is invisible here.
 */
export const instrumentLoaders = (commands: readonly CommandDefinition[]): InstrumentedLoaders => {
  const calls: LoaderCall[] = [];
  const restores: (() => void)[] = [];
  for (const command of commands) {
    for (const loader of ["loadHeadless", "loadTui"] as const) {
      const original = command[loader] as (() => unknown) | undefined;
      if (original === undefined) continue;
      const wrapper = () => {
        const loaded = original.call(command);
        calls.push({ command: command.path.join(" "), loader, deferred: isThenable(loaded) });
        return loaded;
      };
      if (Reflect.set(command, loader, wrapper)) {
        restores.push(() => Reflect.set(command, loader, original));
      }
    }
  }
  return { calls, restore: () => restores.forEach((restore) => restore()) };
};
