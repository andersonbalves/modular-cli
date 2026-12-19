import { Command, CommanderError, InvalidArgumentError, Option } from "commander";
import type { BoundCommand, CommandNode, CommandData } from "@modular-cli/engine";
import type { CommandInput } from "@modular-cli/sdk";
import {
  GLOBAL_OPTION_DESCRIPTIONS,
  HELP_COMMAND_DESCRIPTION,
  HELP_OPTION_DESCRIPTION,
  HELP_TITLES,
  VERSION_OPTION_DESCRIPTION,
  originLabel,
  usageErrorMessage,
} from "./ptbr-labels.js";

export interface ProgramConfig {
  readonly version: string;
  readonly tree: readonly CommandNode[];
  /** Writers for help and version text. Injected: this module never touches `process`. */
  readonly write: { readonly out: (text: string) => void; readonly err: (text: string) => void };
}

export interface SelectedCommand {
  readonly kind: "command";
  readonly path: readonly string[];
  readonly bound: BoundCommand;
  readonly input: CommandInput;
}

export type Parsed =
  | SelectedCommand
  /** Help or version was printed. */
  | { readonly kind: "exit"; readonly exitCode: 0 }
  /** No command: the root or a group without its own handler (REQ-CMD-04). */
  | { readonly kind: "group"; readonly path: readonly string[] }
  | { readonly kind: "usage-error"; readonly message: string };

const GLOBAL_OPTIONS: readonly [string, string][] = [
  ["--json", GLOBAL_OPTION_DESCRIPTIONS.json],
  ["--no-tui", GLOBAL_OPTION_DESCRIPTIONS.noTui],
  ["--simulate-tui", GLOBAL_OPTION_DESCRIPTIONS.simulateTui],
  ["--theme <nome>", GLOBAL_OPTION_DESCRIPTIONS.theme],
  ["--verbose", GLOBAL_OPTION_DESCRIPTIONS.verbose],
  ["--debug-telemetry", GLOBAL_OPTION_DESCRIPTIONS.debugTelemetry],
];

/** Shown after the summary of a command only a view can run (REQ-CMD-03). */
const INTERACTIVE_MARK = " [interativo]";

const argumentSyntax = (arg: NonNullable<CommandData["args"]>[number]): string => {
  const name = `${arg.name}${arg.variadic === true ? "..." : ""}`;
  return arg.required === true ? `<${name}>` : `[${name}]`;
};

const addOptions = (command: Command, data: CommandData): void => {
  for (const option of data.options) {
    const flags = `${option.short === undefined ? "" : `-${option.short}, `}--${option.name}${option.type === "boolean" ? "" : option.valueOptional === true ? " [valor]" : " <valor>"}`;
    const created = new Option(flags, option.description ?? "");
    if (option.type === "number") {
      created.argParser((value: string) => {
        const parsed = Number(value);
        if (value.trim() === "" || Number.isNaN(parsed)) {
          throw new InvalidArgumentError("Esperado um número.");
        }
        return parsed;
      });
    }
    if (option.required === true) created.makeOptionMandatory();
    command.addOption(created);
  }
};

const inputOf = (command: Command, data: CommandData, values: readonly unknown[]): CommandInput => {
  const args: Record<string, string | readonly string[] | undefined> = {};
  data.args.forEach((arg, index) => {
    const value = values[index];
    args[arg.name] = value as string | readonly string[] | undefined;
  });
  const options: Record<string, string | number | boolean | undefined> = {};
  for (const option of data.options) {
    const attribute = command.options
      .find((candidate) => candidate.long === `--${option.name}`)
      ?.attributeName();
    options[option.name] =
      attribute === undefined
        ? undefined
        : (command.getOptionValue(attribute) as string | number | boolean | undefined);
  }
  return { args, options };
};

/** Creates a Commander command for one tree node and, recursively, its children. */
const addNode = (
  parent: Command,
  node: CommandNode,
  path: readonly string[],
  select: (selected: SelectedCommand) => void,
): void => {
  const bound = node.command;
  const command = parent.command(node.segment, { hidden: false });
  const summary =
    bound === undefined
      ? `Comandos de ${path.join(" ")}`
      : `${bound.data.summary}${bound.data.viewOnly === true ? INTERACTIVE_MARK : ""}`;
  command.description(summary);
  if (bound !== undefined) {
    if (bound.data.description !== undefined)
      command.description(`${summary}\n\n${bound.data.description}`);
    for (const arg of bound.data.args) command.argument(argumentSyntax(arg), arg.description ?? "");
    addOptions(command, bound.data);
    command.addHelpText("after", () => {
      const examples = bound.data.examples ?? [];
      const lines = [`\nOrigem: ${originLabel(bound.source)}`];
      if (bound.data.viewOnly === true)
        lines.push("Requer um terminal interativo (não funciona com --json, --no-tui ou em CI).");
      if (examples.length > 0)
        lines.push("", "Exemplos:", ...examples.map((example) => `  ${example}`));
      return `${lines.join("\n")}\n`;
    });
    command.action((...received: unknown[]) => {
      select({
        kind: "command",
        path,
        bound,
        input: inputOf(command, bound.data, received.slice(0, bound.data.args.length)),
      });
    });
  }
  configureCommon(command, node.children.length > 0);
  for (const child of node.children) addNode(command, child, [...path, child.segment], select);
};

const configureCommon = (command: Command, hasChildren: boolean): void => {
  command.helpOption("-h, --help", HELP_OPTION_DESCRIPTION);
  if (hasChildren) command.helpCommand("help [comando]", HELP_COMMAND_DESCRIPTION);
  else command.helpCommand(false);
  command.configureHelp({ styleTitle: (title: string) => HELP_TITLES[title] ?? title });
};

export const buildProgram = (
  config: ProgramConfig,
  select: (selected: SelectedCommand) => void,
): Command => {
  const program = new Command("modular-cli");
  program.description("CLI modular e extensível por addons.");
  // Root options such as -V/--version apply only before the command path, so a command's own
  // `--version` option (for example `self update --version`) reaches the command.
  program.enablePositionalOptions();
  program.version(config.version, "-V, --version", VERSION_OPTION_DESCRIPTION);
  for (const [flags, description] of GLOBAL_OPTIONS)
    program.addOption(new Option(flags, description));
  configureCommon(program, true);
  for (const node of config.tree) addNode(program, node, [node.segment], select);
  const visit = (command: Command): void => {
    command.exitOverride();
    command.configureOutput({
      writeOut: config.write.out,
      writeErr: config.write.err,
      outputError: () => undefined,
    });
    command.commands.forEach(visit);
  };
  visit(program);
  return program;
};

/**
 * Whether argv names the root or a group that has no handler of its own (REQ-CMD-04): every token is a
 * path segment of a node without a command.
 */
export const groupInvocation = (
  tree: readonly CommandNode[],
  rest: readonly string[],
): readonly string[] | undefined => {
  let level = tree;
  let node: CommandNode | undefined;
  for (const token of rest) {
    node = level.find((candidate) => candidate.segment === token);
    if (node === undefined) return undefined;
    level = node.children;
  }
  return node === undefined || node.command === undefined ? rest : undefined;
};

/** Parses `rest` (global flags already removed) against the tree. */
export const parseProgram = async (
  config: ProgramConfig,
  rest: readonly string[],
): Promise<Parsed> => {
  const group = groupInvocation(config.tree, rest);
  if (group !== undefined) return { kind: "group", path: group };
  let selected: SelectedCommand | undefined;
  const program = buildProgram(config, (value) => {
    selected = value;
  });
  try {
    await program.parseAsync([...rest], { from: "user" });
  } catch (error) {
    if (error instanceof CommanderError) {
      if (error.exitCode === 0) return { kind: "exit", exitCode: 0 };
      return { kind: "usage-error", message: usageErrorMessage(error.code, error.message) };
    }
    throw error;
  }
  return selected ?? { kind: "exit", exitCode: 0 };
};

/** The help text of a group (or the root), as Commander renders it. */
export const groupHelp = async (config: ProgramConfig, path: readonly string[]): Promise<void> => {
  const program = buildProgram(config, () => undefined);
  try {
    await program.parseAsync([...path, "--help"], { from: "user" });
  } catch (error) {
    if (!(error instanceof CommanderError)) throw error;
  }
};
