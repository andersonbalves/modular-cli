# ADR 0020 — Native documentation reference

- **Status** — proposed

## Context

ADR 0018 established a static documentation site. The generated API reference currently opens a separate HTML site, outside the shared sidebar, theme and search.

## Decision

Render the three public TypeDoc reflection inputs inside Fumadocs. Generate routes, type links and search entries from a single normalized model keyed by entry point and public export. Use the built declarations as build inputs. Preserve published API URLs with static compatibility pages.

Organize reader navigation around using the CLI and developing Addons, with shared setup and configuration pages. Provide a common module page structure and local, licensed Geist Sans and Mono with system fallbacks.

## Consequences

The documentation build owns reflection schema validation and must compare generated pages with the public export inventory. All search, fonts and API pages remain available from the static export under the configured base path.
