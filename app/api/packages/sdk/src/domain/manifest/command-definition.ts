import type { Result, ResultAsync } from "neverthrow";
import type { CliError } from "../errors/cli-error.js";
import type { CommandInput } from "../execution/execution-env.js";
import type { HeadlessOutput } from "../execution/headless-output.js";
import type { ModeResolver } from "../execution/resolve-mode.js";
import type { AddonContext } from "../ports/addon-context.js";
import type { HeadlessContext } from "../ports/headless-context.js";
import { isNonEmptyString, isRecord, issue, type Checked, type Issue } from "./issue.js";

export interface CommandArg {
  /** Name shown in help and the key of the value in `input.args`; lowercase kebab-case. */
  readonly name: string;
  /** One line shown in help. */
  readonly description?: string;
  /**
   * Whether the command fails with `VALIDATION` when the value is missing.
   *
   * @defaultValue `false`
   */
  readonly required?: boolean;
  /** Collects the remaining positional values; only the last argument may be variadic. */
  readonly variadic?: boolean;
}

export type CommandOptionType = "string" | "number" | "boolean";

export interface CommandOption {
  /** Long name, used as `--name`; lowercase kebab-case. */
  readonly name: string;
  /** One-letter alias, used as `-x`. */
  readonly short?: string;
  /** One line shown in help. */
  readonly description?: string;
  /** How the value is parsed: `string`, `number` or `boolean` (a flag without value). */
  readonly type: CommandOptionType;
  /**
   * Whether the command fails with `VALIDATION` when the option is missing.
   *
   * @defaultValue `false`
   */
  readonly required?: boolean;
  /**
   * For a `string` option: it may be given without a value (`--resume` or `--resume s1`). Without a
   * value the command receives `true`.
   *
   * @defaultValue `false`
   */
  readonly valueOptional?: boolean;
}

/** What `loadHeadless` resolves to (REQ-ADDON-05). */
export interface HeadlessModule {
  /** Runs the command: returns the output, or a `CliError` for an expected failure. */
  execute(
    input: CommandInput,
    context: HeadlessContext,
  ): Result<HeadlessOutput, CliError> | ResultAsync<HeadlessOutput, CliError>;
}

export interface TuiViewProps {
  /** Parsed arguments and options of the command. */
  readonly input: CommandInput;
  /** The ports the view may use: config, logger, auth, storage and the like. */
  readonly context: AddonContext;
  /** Ends the view; `mountTui` resolves with this exit code. */
  readonly onExit: (exitCode: number) => void;
}

/** A view is a function component; the SDK stays free of `react`, so its result type is open. */
export type TuiView = (props: TuiViewProps) => unknown;

export interface TuiModule {
  readonly View: TuiView;
  /**
   * Draws the view on the terminal's alternate screen, like vim or htop; the Host restores the
   * previous content when it ends (REQ-ADDON-10). Read the screen size with `useScreen()` from
   * `@modular-cli/tui-components`.
   *
   * @defaultValue `false`
   */
  readonly fullScreen?: boolean;
}

export interface CommandDefinition {
  /** Lowercase kebab-case segments, e.g. `["skills", "list"]`. */
  readonly path: readonly string[];
  /** One line shown in the command list. */
  readonly summary: string;
  /** Longer text shown in the command's help. */
  readonly description?: string;
  /** Full command lines shown in the command's help. */
  readonly examples?: readonly string[];
  /** Positional arguments, in order. */
  readonly args?: readonly CommandArg[];
  /** Named options. */
  readonly options?: readonly CommandOption[];
  /** Picks `tui` or `headless` from the input and the environment when the command has both loaders. */
  readonly resolveMode?: ModeResolver;
  /**
   * Stage 2 of lazy loading: imported only when the command runs headless. A command declares
   * `loadHeadless`, `loadTui` or both (REQ-ADDON-09); one without `loadHeadless` is view-only.
   */
  readonly loadHeadless?: () => Promise<HeadlessModule>;
  /** Stage 2 of lazy loading: imported only when the command opens its Ink view. */
  readonly loadTui?: () => Promise<TuiModule>;
}

/** Identity helper that keeps literal types and checks the shape at the definition site. */
export const defineCommand = <const C extends CommandDefinition>(command: C): C => command;

const SEGMENT_PATTERN = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
export const isValidSegment = (value: unknown): value is string =>
  typeof value === "string" && SEGMENT_PATTERN.test(value);

const OPTION_TYPES: readonly unknown[] = ["string", "number", "boolean"];

const optionalString = (
  record: Readonly<Record<string, unknown>>,
  key: string,
  where: string,
): Issue[] =>
  record[key] === undefined || typeof record[key] === "string"
    ? []
    : [issue(`${where}.${key}: deve ser texto`)];

const checkArgs = (value: unknown, where: string): Checked<readonly CommandArg[]> => {
  if (!Array.isArray(value))
    return { value: undefined, issues: [issue(`${where}.args: deve ser uma lista`)] };
  const issues: Issue[] = [];
  const args: CommandArg[] = [];
  value.forEach((raw: unknown, index) => {
    const at = `${where}.args[${index}]`;
    if (!isRecord(raw)) {
      issues.push(issue(`${at}: deve ser um objeto`));
      return;
    }
    if (!isValidSegment(raw["name"]))
      issues.push(issue(`${at}.name: deve ser kebab-case minúsculo`));
    for (const flag of ["required", "variadic"] as const) {
      if (raw[flag] !== undefined && typeof raw[flag] !== "boolean") {
        issues.push(issue(`${at}.${flag}: deve ser booleano`));
      }
    }
    issues.push(...optionalString(raw, "description", at));
    if (raw["variadic"] === true && index !== value.length - 1) {
      issues.push(
        issue(`${where}.args: o argumento variádico "${String(raw["name"])}" deve ser o último`),
      );
    }
    if (typeof raw["name"] === "string") {
      args.push({
        name: raw["name"],
        ...(typeof raw["description"] === "string" ? { description: raw["description"] } : {}),
        ...(typeof raw["required"] === "boolean" ? { required: raw["required"] } : {}),
        ...(typeof raw["variadic"] === "boolean" ? { variadic: raw["variadic"] } : {}),
      });
    }
  });
  return { value: args, issues };
};

const checkOptions = (value: unknown, where: string): Checked<readonly CommandOption[]> => {
  if (!Array.isArray(value)) {
    return { value: undefined, issues: [issue(`${where}.options: deve ser uma lista`)] };
  }
  const issues: Issue[] = [];
  const options: CommandOption[] = [];
  value.forEach((raw: unknown, index) => {
    const at = `${where}.options[${index}]`;
    if (!isRecord(raw)) {
      issues.push(issue(`${at}: deve ser um objeto`));
      return;
    }
    if (!isValidSegment(raw["name"]))
      issues.push(issue(`${at}.name: deve ser kebab-case minúsculo`));
    if (!OPTION_TYPES.includes(raw["type"])) {
      issues.push(issue(`${at}.type: deve ser "string", "number" ou "boolean"`));
    }
    if (
      raw["short"] !== undefined &&
      !(typeof raw["short"] === "string" && /^[a-zA-Z]$/.test(raw["short"]))
    ) {
      issues.push(issue(`${at}.short: deve ser uma única letra`));
    }
    if (raw["required"] !== undefined && typeof raw["required"] !== "boolean") {
      issues.push(issue(`${at}.required: deve ser booleano`));
    }
    if (raw["valueOptional"] !== undefined && typeof raw["valueOptional"] !== "boolean") {
      issues.push(issue(`${at}.valueOptional: deve ser booleano`));
    } else if (raw["valueOptional"] === true && raw["type"] !== "string") {
      issues.push(issue(`${at}.valueOptional: só vale para opções "string"`));
    }
    issues.push(...optionalString(raw, "description", at));
    if (typeof raw["name"] === "string" && OPTION_TYPES.includes(raw["type"])) {
      options.push({
        name: raw["name"],
        type: raw["type"] as CommandOptionType,
        ...(typeof raw["short"] === "string" ? { short: raw["short"] } : {}),
        ...(typeof raw["description"] === "string" ? { description: raw["description"] } : {}),
        ...(typeof raw["required"] === "boolean" ? { required: raw["required"] } : {}),
        ...(raw["valueOptional"] === true ? { valueOptional: true } : {}),
      });
    }
  });
  return { value: options, issues };
};

/** Shape check of one command. Loader functions are only checked for their type, never called. */
export const checkCommand = (raw: unknown, index: number): Checked<CommandDefinition> => {
  if (!isRecord(raw)) {
    return { value: undefined, issues: [issue(`commands[${index}]: deve ser um objeto`)] };
  }
  const path = raw["path"];
  const pathIsValid =
    Array.isArray(path) && path.length > 0 && path.every((segment) => isValidSegment(segment));
  const where = pathIsValid ? `commands[${(path as string[]).join(" ")}]` : `commands[${index}]`;
  const issues: Issue[] = [];
  if (!pathIsValid) {
    issues.push(
      issue(`${where}.path: deve ser uma lista não vazia de segmentos kebab-case minúsculos`),
    );
  }
  if (!isNonEmptyString(raw["summary"]))
    issues.push(issue(`${where}.summary: deve ser um texto não vazio`));
  issues.push(...optionalString(raw, "description", where));
  if (
    raw["examples"] !== undefined &&
    !(
      Array.isArray(raw["examples"]) && raw["examples"].every((e: unknown) => typeof e === "string")
    )
  ) {
    issues.push(issue(`${where}.examples: deve ser uma lista de textos`));
  }
  const args = raw["args"] === undefined ? undefined : checkArgs(raw["args"], where);
  const options = raw["options"] === undefined ? undefined : checkOptions(raw["options"], where);
  issues.push(...(args?.issues ?? []), ...(options?.issues ?? []));
  for (const key of ["loadHeadless", "loadTui", "resolveMode"] as const) {
    if (raw[key] !== undefined && typeof raw[key] !== "function") {
      issues.push(issue(`${where}.${key}: deve ser uma função`));
    }
  }
  if (raw["loadHeadless"] === undefined && raw["loadTui"] === undefined) {
    issues.push(issue(`${where}: deve declarar loadHeadless, loadTui ou ambos`));
  }
  if (issues.length > 0) return { value: undefined, issues };
  return {
    issues,
    value: {
      path: [...(path as string[])],
      summary: raw["summary"] as string,
      ...(typeof raw["description"] === "string" ? { description: raw["description"] } : {}),
      ...(Array.isArray(raw["examples"]) ? { examples: [...(raw["examples"] as string[])] } : {}),
      ...(args?.value === undefined ? {} : { args: args.value }),
      ...(options?.value === undefined ? {} : { options: options.value }),
      ...(typeof raw["resolveMode"] === "function"
        ? { resolveMode: raw["resolveMode"] as ModeResolver }
        : {}),
      ...(typeof raw["loadHeadless"] === "function"
        ? { loadHeadless: raw["loadHeadless"] as NonNullable<CommandDefinition["loadHeadless"]> }
        : {}),
      ...(typeof raw["loadTui"] === "function"
        ? { loadTui: raw["loadTui"] as NonNullable<CommandDefinition["loadTui"]> }
        : {}),
    },
  };
};

/** Duplicate paths across one manifest (REQ-ADDON-04). */
export const checkDuplicatePaths = (commands: readonly CommandDefinition[]): Issue[] => {
  const seen = new Set<string>();
  const reported = new Set<string>();
  const issues: Issue[] = [];
  for (const { path } of commands) {
    const key = path.join(" ");
    if (seen.has(key) && !reported.has(key)) {
      reported.add(key);
      issues.push(issue(`commands: o caminho "${key}" está duplicado`));
    }
    seen.add(key);
  }
  return issues;
};
