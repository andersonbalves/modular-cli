import { DocsLayout } from "fumadocs-ui/layouts/docs";
import type { ReactNode } from "react";
import { apiIndex } from "../../lib/api-reference";
import { baseOptions } from "../../lib/layout.shared";
import { source } from "../../lib/source";

export default async function Layout({ children }: { children: ReactNode }) {
  const tree = source.getPageTree();
  const reference = tree.children.find(
    (node) => node.type === "folder" && node.index?.url === "/docs/referencia",
  );
  if (reference?.type === "folder") {
    const packages = await apiIndex();
    reference.children = [
      ...reference.children,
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
    ];
  }
  return (
    <DocsLayout tree={tree} {...baseOptions()}>
      {children}
    </DocsLayout>
  );
}
