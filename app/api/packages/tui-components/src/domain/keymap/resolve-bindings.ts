import { isReservedKey, RESERVED_KEYS, type ReservedAction } from "@modular-cli/ui-core";

/** An addon asked for a key the host reserves. The registration is ignored and reported. */
export interface KeyConflict {
  /** Id of the Addon that asked for the key. */
  readonly addonId: string;
  /** The reserved key it asked for. */
  readonly key: string;
  /** The Host action that owns the key. */
  readonly reservedFor: ReservedAction;
}

export interface ResolvedBindings {
  readonly accepted: readonly string[];
  readonly conflicts: readonly KeyConflict[];
}

/** Splits an addon's requested keys into the ones it may use and the reserved ones it may not. */
export const resolveBindings = (
  addonId: string,
  requested: readonly string[],
): ResolvedBindings => {
  const accepted: string[] = [];
  const conflicts: KeyConflict[] = [];
  for (const key of requested) {
    if (isReservedKey(key)) conflicts.push({ addonId, key, reservedFor: RESERVED_KEYS[key] });
    else accepted.push(key);
  }
  return { accepted, conflicts };
};

/** The subset of Ink's `Key` the keymap looks at. */
export interface KeyFlags {
  readonly upArrow?: boolean;
  readonly downArrow?: boolean;
  readonly leftArrow?: boolean;
  readonly rightArrow?: boolean;
  readonly pageUp?: boolean;
  readonly pageDown?: boolean;
  readonly home?: boolean;
  readonly end?: boolean;
  readonly return?: boolean;
  readonly escape?: boolean;
  readonly tab?: boolean;
  readonly backspace?: boolean;
  readonly delete?: boolean;
  readonly ctrl?: boolean;
  readonly shift?: boolean;
  readonly meta?: boolean;
}

const NAMED: readonly (readonly [keyof KeyFlags, string])[] = [
  ["upArrow", "up"],
  ["downArrow", "down"],
  ["leftArrow", "left"],
  ["rightArrow", "right"],
  ["pageUp", "pageup"],
  ["pageDown", "pagedown"],
  ["home", "home"],
  ["end", "end"],
  ["return", "enter"],
  ["escape", "esc"],
  ["tab", "tab"],
  ["backspace", "backspace"],
  ["delete", "delete"],
];

/**
 * A key press as a chord string such as `ctrl+c`, `esc`, `shift+tab` or `?`. Letters are lowercase;
 * `shift+` appears only on named keys, since a shifted character already carries its own symbol.
 */
export const chordOf = (input: string, key: KeyFlags): string | undefined => {
  const named = NAMED.find(([flag]) => key[flag] === true)?.[1];
  const base = named ?? (input === "" ? undefined : input.toLowerCase());
  if (base === undefined) return undefined;
  const modifiers = [
    key.ctrl === true ? "ctrl" : undefined,
    key.meta === true ? "meta" : undefined,
    key.shift === true && named !== undefined ? "shift" : undefined,
  ].filter((modifier) => modifier !== undefined);
  return [...modifiers, base].join("+");
};
