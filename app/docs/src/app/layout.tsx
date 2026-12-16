import "./style.css";
import type { ReactNode } from "react";

export const metadata = { title: "modular-cli", description: "Documentação do modular-cli" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="pt-BR"><body>{children}</body></html>;
}
