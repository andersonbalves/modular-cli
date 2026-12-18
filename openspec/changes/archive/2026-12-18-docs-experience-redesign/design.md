# Design

## Context

ADR 0016 defines a static, isolated site. The current home repeats four destinations and the installation link skips the Hello demos. CommandIndex links to separate TypeDoc sites. generate-reference.ts already writes reflection JSON alongside HTML. The Mermaid viewer currently chooses default or dark.

## Goals / Non-Goals

Make the first command easy to try and API details easy to find from a guide. Preserve PT-BR content, local search, existing capture safeguards and static delivery. No CLI runtime changes, direct sibling source imports or new application flows. Documentation review uses browser checks and build fixtures. CLI BDD, flow diagrams for implementation, exit codes and JSON envelopes are outside this change.

## Decisions

### Composition and navigation

Prototype home, Skills and DataTable together before extending the system. Use a twelve-column desktop grid. Give five columns to the home heading, prerequisites, installation snippet and two paths, seven to the real Hello example. A broad SVG curve guides attention to the preview. Below it, show task links and the ecosystem. Reverse the emphasis on module openings. Stack in DOM order on phones. Hide decorative SVG from assistive technology and keep it outside hit testing.

Use local Geist Sans and Mono with license files and system fallbacks. Derive accessible foregrounds and translucent surfaces from Latte and Mocha. Start with blue for Core, lavender for SDK, teal for TUI, green for Skills, peach for Devin and mauve for architecture. Keep status colors independent. Only intersect shapes for verified relationships, label the shared API and repeat the relationship in ordinary text. Use an alternative stacked layout where labels collide.

Drive module openings and navigation from one descriptor per module with name, accent, graphic, example and canonical links. Organize guides around using the CLI, building Addons and contributing. Keep reference and history directly accessible. Preserve existing URLs by changing navigation labels first. Separate each maintenance and permission operation before adding copy controls. Use Steps and Files in the first Addon guide, Tabs for equivalent alternatives and Callout before risky operations.

### Native API and command pages

Root orchestration builds public declarations from package source. Retain the isolated TypeDoc tool and consume its three JSON outputs. Reading raw sibling TypeScript would bypass package boundaries. Keep package names and subpath exports distinct.

1. In app/docs/src/adapters/outbound/reference validate input shape and identify the source file. Resolve reflection IDs within each document.
2. In domain/documentation/reference map public symbols into deterministic records keyed by entry point and qualified export name. Resolve reexports, group overloads, link recursive types by key and render external types as text when no reviewed link exists. Reject collisions and unsupported constructs that would lose contract information.
3. Generate static Fumadocs pages, sidebar entries and search records from the same records. Index names, summaries and member names. Escape comment text and render examples as code without evaluating MDX. Use TypeTable for normalized fields and code blocks for signatures. Exercise AutoTypeTable on a staged public declaration in a guide. If isolated reexports cannot resolve, use the normalized table there too.
4. Extend the existing command model and search route. Group by first path segment, retain detail URLs and connect related errors and examples from reviewed metadata.

### Captures and diagrams

Use a reviewed example registry keyed by component and state. Capture fixtures against built public packages with fixed terminal dimensions and synthetic data. Display the same fixture source and validated ANSI output or local recording. Include text equivalents. Classify exports so helpers and providers without standalone UI are documented through usage examples. Load playback and Mermaid on demand.

Map shared tokens to Mermaid base theme variables and scoped SVG styles for nodes, edges, clusters and labels. Re-render on theme changes, discard stale renders and embed resolved styles in exports. Preserve strict rendering, sanitization and source fallback.

## Risks / Trade-offs

- TypeDoc schema drift can silently omit members. Pin the tool, compare public export keys against generated routes and test malformed inputs.
- Rich previews increase page weight. Keep static text available before loading replay controls.
- Shape transparency can harm contrast. Review both themes with keyboard, zoom, reduced motion and narrow widths. Keep text on solid surfaces.

## Migration Plan

Record navigation, old public URLs and baseline screenshots first. Document the ADR 0016 follow-up. Generate native pages alongside the current output until coverage, links and search pass. Map legacy package indexes and published symbol paths to static compatibility pages with direct links under DOCS_BASE_PATH. Replace the HTML output check with native route checks before removing TypeDoc HTML generation. Validate the staged export before swapping it in. Restore the prior export if publication checks fail.
