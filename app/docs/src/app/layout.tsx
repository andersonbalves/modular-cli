import "./style.css";
import { RootProvider } from "fumadocs-ui/provider/next";
import type { ReactNode } from "react";
import { SearchDialog } from "../components/search-dialog";
import { ptBR } from "../lib/locale";

export const metadata = { title: "modular-cli", description: "Documentação do modular-cli" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <body className="flex min-h-screen flex-col">
        <RootProvider search={{ SearchDialog }} i18n={{ locale: "pt-BR", translations: ptBR }}>
          {children}
        </RootProvider>
      </body>
    </html>
  );
}
