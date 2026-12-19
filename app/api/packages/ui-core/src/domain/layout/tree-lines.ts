export interface TreeNode {
  /** Text of the node. */
  readonly label: string;
  /** Child nodes, drawn indented under this one. */
  readonly children?: readonly TreeNode[];
}

export interface TreeLine {
  readonly text: string;
  readonly depth: number;
}

/** The tree as indented lines with box-drawing connectors. */
export const treeLines = (nodes: readonly TreeNode[]): TreeLine[] => {
  const lines: TreeLine[] = [];
  const visit = (children: readonly TreeNode[], prefix: string, depth: number): void => {
    children.forEach((node, index) => {
      const last = index === children.length - 1;
      lines.push({ text: `${prefix}${last ? "└─ " : "├─ "}${node.label}`, depth });
      visit(node.children ?? [], `${prefix}${last ? "   " : "│  "}`, depth + 1);
    });
  };
  visit(nodes, "", 0);
  return lines;
};
