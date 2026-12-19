/** The guard that ties the catalog to the public contracts (REQ-SHOW-03). Pure: callers pass the facts in. */
import type { UiPort } from "@modular-cli/sdk";

/** Providers, hooks and pure helpers: described as text on the gallery's "Foundation" page. */
export const FOUNDATION_EXPORTS: readonly string[] = [
  "ThemeProvider",
  "TerminalProvider",
  "KeymapProvider",
  "useTheme",
  "useTokenStyle",
  "useTerminalColumns",
  "useScreen",
  "useKeybindings",
  "useBackHandler",
  "useCancelableAction",
  "resolveToken",
  "colorEnabledFor",
  "isThemeName",
  "resolveThemeName",
  "THEME_NAMES",
  "THEME_TOKENS",
  "DEFAULT_THEME",
  "RESERVED_KEYS",
  "isReservedKey",
  "chordOf",
  "resolveBindings",
  "viewportWindow",
  "truncate",
  "columnWidths",
];

/** Public exports the showcase leaves out, each with the reason. */
export const EXCLUDED_EXPORTS: Readonly<Record<string, string>> = {
  AddonErrorBoundary:
    "The Host wraps every view in it; the gallery relies on it and a deliberate failure would read as a bug.",
  mountTui: "Takes over the terminal for the Host; a demo would nest a second renderer.",
  renderToString: "Static rendering for the Host and tests; it produces no live preview.",
};

/** Every method of `UiPort`. The type check below fails to compile when `UiPort` gains one. */
export const UI_METHODS = ["spinner", "progress"] as const satisfies readonly (keyof UiPort)[];

type Missing = Exclude<keyof UiPort, (typeof UI_METHODS)[number]>;
const everyUiMethodListed: [Missing] extends [never] ? true : never = true;
void everyUiMethodListed;

export interface CompletenessInput {
  /** Runtime export names of `@modular-cli/tui-components`. */
  readonly exports: readonly string[];
  readonly blockKinds: readonly string[];
  readonly uiMethods: readonly string[];
  readonly shownComponents: readonly string[];
  readonly shownBlockKinds: readonly string[];
  readonly shownUiMethods: readonly string[];
  readonly foundation: readonly string[];
  readonly excluded: Readonly<Record<string, string>>;
}

export type FindingCode =
  | "UNCLASSIFIED_EXPORT"
  | "AMBIGUOUS_EXPORT"
  | "STALE_ENTRY"
  | "MISSING_REASON"
  | "BLOCK_KIND_NOT_SHOWN"
  | "UI_METHOD_NOT_SHOWN";

export interface Finding {
  readonly code: FindingCode;
  readonly name: string;
  readonly message: string;
}

const finding = (code: FindingCode, name: string, message: string): Finding => ({
  code,
  name,
  message,
});

export const checkCompleteness = (input: CompletenessInput): readonly Finding[] => {
  const exported = new Set(input.exports);
  const excludedNames = Object.keys(input.excluded);
  const lists: readonly (readonly [string, readonly string[]])[] = [
    ["shown", input.shownComponents],
    ["foundation", input.foundation],
    ["excluded", excludedNames],
  ];

  const unclassified = input.exports
    .filter((name) => !lists.some(([, names]) => names.includes(name)))
    .map((name) =>
      finding(
        "UNCLASSIFIED_EXPORT",
        name,
        `${name} is exported by tui-components but is neither shown, foundation nor excluded.`,
      ),
    );

  const ambiguous = input.exports
    .filter((name) => lists.filter(([, names]) => names.includes(name)).length > 1)
    .map((name) =>
      finding("AMBIGUOUS_EXPORT", name, `${name} is classified in more than one list.`),
    );

  const stale = lists
    .flatMap(([list, names]) => names.map((name) => [list, name] as const))
    .filter(([, name]) => !exported.has(name))
    .map(([list, name]) =>
      finding("STALE_ENTRY", name, `${name} is in the ${list} list but is no longer exported.`),
    );

  const noReason = excludedNames
    .filter((name) => (input.excluded[name] ?? "").trim() === "")
    .map((name) => finding("MISSING_REASON", name, `${name} is excluded without a reason.`));

  const blocks = input.blockKinds
    .filter((kind) => !input.shownBlockKinds.includes(kind))
    .map((kind) =>
      finding("BLOCK_KIND_NOT_SHOWN", kind, `Block kind ${kind} is not demonstrated.`),
    );

  const methods = input.uiMethods
    .filter((method) => !input.shownUiMethods.includes(method))
    .map((method) => finding("UI_METHOD_NOT_SHOWN", method, `ui.${method} is not demonstrated.`));

  return [...unclassified, ...ambiguous, ...stale, ...noReason, ...blocks, ...methods];
};
