import type { ReactNode } from "react";

/** Shared window header for captured commands and component demonstrations. */
export function TerminalBar({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="terminal-bar">
      <span className="terminal-dots" aria-hidden="true">
        <span />
        <span />
        <span />
      </span>
      <span className="terminal-title">{title}</span>
      {children}
    </div>
  );
}
