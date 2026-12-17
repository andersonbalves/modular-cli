import "./style.css";
import Link from "next/link";
import { RootProvider } from "fumadocs-ui/provider/next";
import type { ReactNode } from "react";
import { Search } from "../components/search";
import { Theme } from "../components/theme";
import { ptBR } from "../lib/locale";
import { sections } from "../lib/navigation";

export const metadata = { title: "modular-cli", description: "Documentação do modular-cli" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <body>
        <RootProvider
          theme={{ enabled: false }}
          search={{ enabled: false }}
          i18n={{ locale: "pt-BR", translations: ptBR }}
        >
          <header>
            <Link href="/" className="brand">
              modular-cli
            </Link>
            <nav aria-label="Seções principais">
              {sections.map((section) => (
                <Link key={section.href} href={section.href}>
                  {section.title}
                </Link>
              ))}
              <Link href="/docs/changelog">Histórico</Link>
            </nav>
            <Theme />
          </header>
          <div className="container">
            <Search basePath={process.env.DOCS_BASE_PATH || ""} />
            {children}
          </div>
        </RootProvider>
      </body>
    </html>
  );
}
