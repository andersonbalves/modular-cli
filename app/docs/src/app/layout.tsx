import "./style.css";
import localFont from "next/font/local";
import { RootProvider } from "fumadocs-ui/provider/next";
import type { ReactNode } from "react";
import { SearchDialog } from "../components/search-dialog";
import { ptBR } from "../lib/locale";

const geist = localFont({
  src: "./fonts/geist-latin.woff2",
  variable: "--font-geist",
  display: "swap",
  weight: "100 900",
});
const geistMono = localFont({
  src: "./fonts/geist-mono-latin.woff2",
  variable: "--font-geist-mono",
  display: "swap",
  weight: "100 900",
});

export const metadata = { title: "modular-cli", description: "Documentação do modular-cli" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="pt-BR"
      className={`${geist.variable} ${geistMono.variable}`}
      suppressHydrationWarning
    >
      <body className="flex min-h-screen flex-col">
        <RootProvider search={{ SearchDialog }} i18n={{ locale: "pt-BR", translations: ptBR }}>
          {children}
        </RootProvider>
      </body>
    </html>
  );
}
