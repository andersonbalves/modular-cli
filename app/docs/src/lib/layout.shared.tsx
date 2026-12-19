import type { BaseLayoutProps } from "fumadocs-ui/layouts/shared";

/** Navigation shared by the landing page and the documentation sections. */
export function baseOptions(): BaseLayoutProps {
  return {
    nav: { title: <span className="font-semibold">modular-cli</span>, url: "/" },
    links: [{ text: "Histórico", url: "/docs/changelog", active: "nested-url" }],
  };
}
