import { DocsLayout } from "fumadocs-ui/layouts/docs";
import { Blocks, BookOpen, GitBranch, History, TerminalSquare } from "lucide-react";
import type { ReactNode } from "react";
import { apiIndex } from "../../lib/api-reference";
import { baseOptions } from "../../lib/layout.shared";
import { source } from "../../lib/source";

export default async function Layout({ children }: { children: ReactNode }) {
  const tree = source.getPageTree();
  const packages = await apiIndex();
  const navigation = {
    ...tree,
    children: tree.children.map((node) => {
      if (node.type === "folder" && node.index) {
        const icons: Record<string, ReactNode> = {
          "/docs/documentacao": <TerminalSquare />,
          "/docs/addons": <Blocks />,
          "/docs/arquitetura": <GitBranch />,
          "/docs/referencia": <BookOpen />,
          "/docs/changelog": <History />,
        };
        if (icons[node.index.url]) node = { ...node, icon: icons[node.index.url] };
      }
      if (node.type !== "folder" || node.index?.url !== "/docs/referencia") return node;
      return {
        ...node,
        children: [
          ...node.children,
          ...packages.map((pkg) => ({
            type: "folder" as const,
            name: pkg.name,
            index: { type: "page" as const, name: pkg.name, url: pkg.url },
            children: pkg.exports.map((item) => ({
              type: "page" as const,
              name: item.name,
              url: item.url,
            })),
          })),
        ],
      };
    }),
  };
  return (
    <DocsLayout tree={navigation} {...baseOptions()}>
      {children}
    </DocsLayout>
  );
}
