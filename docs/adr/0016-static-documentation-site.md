# ADR 0016 — Static documentation site

- **Status** — accepted
- **Date** — 2026-12-17

## Context

Users, Addon authors and contributors had no single place to learn the CLI. Guides lived in READMEs, the command reference existed only as `--help`, and the SDK reference only as type declarations. The repository is a set of independent pnpm projects orchestrated by the root Taskfile (ADR 0007), and the site must not become a runtime dependency of the CLI nor import sibling project sources.

## Decision

- **Private project.** `app/docs` is a private pnpm project: Next.js App Router with static export, trailing slashes and a configurable base path (`DOCS_BASE_PATH`), Fumadocs Core/UI and MDX, Tailwind v4 through PostCSS with the Fumadocs Catppuccin preset (Latte and Mocha). Fumadocs' `HomeLayout`, `DocsLayout` and `DocsPage` supply the shell, sidebar tabs (one root folder per section), table of contents and search dialog. The landing page offers four independently navigated sections — Documentação, Desenvolvimento de Addons, Referência and Arquitetura — plus a changelog, all in PT-BR. One current version only.
- **No runtime services.** Search is a build-time index queried in the browser; the site uses system fonts, and Mermaid, the asciinema player and Shiki load from local assets. The export works under a prefix with external requests blocked.
- **Generated reference.** Root orchestration supplies built public manifests, command help and TypeDoc output for the SDK, its testing helpers and the TUI components. Docs never imports sibling sources nor runs command loaders. Missing or malformed metadata fails the build naming the source.
- **Reviewed imports only.** Accepted ADRs, the glossary and an explicit list of `flow.mmd` files are copied into the isolated build; private engineering notes are not. Local links and assets are checked before an export replaces the previous one.
- **Diagrams.** Mermaid renders strict SVG, sanitized without links or foreign objects, with zoom, pan, fit, reset, fullscreen, keyboard alternatives, source copy and SVG/PNG download; a render failure leaves the source text and a diagnostic.
- **Workflow.** `task setup` installs the project; `docs:dev`, `docs:build`, `docs:preview` and `docs:check` are root tasks, and `task check` runs docs after api, core and addons-examples (REQ-DEV-09).

## Consequences

- The reference changes with public metadata and cannot drift from a second declaration.
- Every build costs a full capture and export (about 75 s locally); hosting and deployment remain out of scope.
- The site follows Fumadocs' layouts, so a Fumadocs upgrade can change the shell; the terminal frame and diagram viewer are local components themed with the same Catppuccin tokens.

## Alternatives considered

- **Importing project sources for the reference** — couples the site to internal layouts and can execute loader code; generated public metadata keeps the boundary of ADR 0002.
- **Hosted search** — adds a runtime service and leaks queries; a static index is enough for the current size.
