import type { CommandNode } from "@modular-cli/engine";

/** What the shell hands the group selector TUI (loaded lazily by the caller of `createCli`). */
export interface GroupSelectorRequest {
  readonly path: readonly string[];
  readonly tree: readonly CommandNode[];
  readonly theme: string;
  /** Runs the chosen command path through the normal headless/TUI flow; resolves with its exit code. */
  readonly runPath: (path: readonly string[]) => Promise<number>;
}

export interface SelectorItem {
  readonly label: string;
  readonly hint: string;
  /** A group opens its children; a command runs. */
  readonly kind: "group" | "command";
  readonly path: readonly string[];
}

/** The node reached by following `path` from the roots, if every segment exists. */
export const nodeAtPath = (
  tree: readonly CommandNode[],
  path: readonly string[],
): CommandNode | undefined => {
  let level = tree;
  let node: CommandNode | undefined;
  for (const segment of path) {
    node = level.find((candidate) => candidate.segment === segment);
    if (node === undefined) return undefined;
    level = node.children;
  }
  return node;
};

/** What the selector lists at `path`: the roots, or the children of the group at `path`. */
export const selectorItems = (
  tree: readonly CommandNode[],
  path: readonly string[],
): readonly SelectorItem[] => {
  const nodes = path.length === 0 ? tree : (nodeAtPath(tree, path)?.children ?? []);
  return nodes.map((node) => {
    const nodePath = [...path, node.segment];
    if (node.command !== undefined) {
      return {
        label: node.segment,
        hint: node.command.data.summary,
        kind: "command",
        path: nodePath,
      };
    }
    const count = node.children.length;
    return {
      label: `${node.segment} ›`,
      hint: count === 1 ? "1 comando ou grupo" : `${count} comandos ou grupos`,
      kind: "group",
      path: nodePath,
    };
  });
};

/** The path one level up, or `undefined` at the root. */
export const parentPath = (path: readonly string[]): readonly string[] | undefined =>
  path.length === 0 ? undefined : path.slice(0, -1);
