import { HomeLayout } from "fumadocs-ui/layouts/home";
import type { ReactNode } from "react";
import { baseOptions } from "../../lib/layout.shared";
import { sections } from "../../lib/navigation";

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <HomeLayout
      {...baseOptions()}
      links={[
        ...sections.map((section) => ({ text: section.title, url: section.href })),
        ...(baseOptions().links ?? []),
      ]}
    >
      {children}
    </HomeLayout>
  );
}
