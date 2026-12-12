import { warning, type HostWarning } from "../home/warnings.js";
import type { CommandData } from "./cache-entry.js";
import type { CommandSource } from "./source.js";

export interface BoundCommand {
  readonly source: CommandSource;
  readonly data: CommandData;
}

/** A node of the command tree: a group, a command, or both (a command with subcommands). */
export interface CommandNode {
  readonly segment: string;
  readonly command?: BoundCommand;
  readonly children: readonly CommandNode[];
}

export interface CommandTree {
  readonly root: readonly CommandNode[];
  readonly warnings: readonly HostWarning[];
}

interface Mutable {
  segment: string;
  command?: BoundCommand;
  children: Mutable[];
}

const describe = (source: CommandSource): string => `${source.addonId} (${source.packageName})`;

/**
 * Builds the tree from sources in discovery order. Two sources declaring the same path are never both
 * registered: the first wins and the other command is reported (REQ-CMD-01).
 */
export const buildCommandTree = (sources: readonly CommandSource[]): CommandTree => {
  const root: Mutable[] = [];
  const warnings: HostWarning[] = [];
  for (const source of sources) {
    for (const data of source.manifest.commands) {
      let level = root;
      let node: Mutable | undefined;
      for (const segment of data.path) {
        node = level.find((candidate) => candidate.segment === segment);
        if (node === undefined) {
          node = { segment, children: [] };
          level.push(node);
        }
        level = node.children;
      }
      if (node === undefined) continue;
      if (node.command !== undefined) {
        warnings.push(
          warning(
            "COMMAND_CONFLICT",
            `O comando "${data.path.join(" ")}" de ${describe(source)} conflita com ${describe(node.command.source)} e foi ignorado.`,
          ),
        );
        continue;
      }
      node.command = { source, data };
    }
  }
  return { root, warnings };
};

/** Finds the node at a path, or `undefined`. */
export const findNode = (
  root: readonly CommandNode[],
  path: readonly string[],
): CommandNode | undefined => {
  let level = root;
  let node: CommandNode | undefined;
  for (const segment of path) {
    node = level.find((candidate) => candidate.segment === segment);
    if (node === undefined) return undefined;
    level = node.children;
  }
  return node;
};
