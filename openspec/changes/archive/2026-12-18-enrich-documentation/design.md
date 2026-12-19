# Design

## Context

See proposal.md for motivation. Current state that shapes the approach, all in `app/docs`:

- `adapters/outbound/reference/reviewed-content.ts` imports ADRs from a fixed list and rewrites two slugs (0018 and 0019 are published as 0013 and 0014). It also imports `GLOSSARY.md` and three `flow.mmd` files by path.
- The capture planner (`domain/documentation/capture/scenario.ts`) accepts only `hello say Ana` and `hello ask`, and the schema pins `exitCode` to `0`. The capture workspace (`adapters/outbound/capture/prepare.ts`) builds api, core and Hello only.
- `adapters/outbound/reference/check-links.ts` already checks site links. Generated recordings (`.ansi`, `.cast`) are never tracked; a tracked one fails every run (ADR 0019).
- The Showcase gallery (`showcase gallery`) is a list plus a live preview, driven by `up`, `down`, `enter`, `esc` and character keys (`gallery.state.ts`). A completeness guard ties its catalog to the public exports of `tui-components`, with declared exclusions.
- `scripts/check-tools.mjs` verifies required tools and has no optional tier.

## Goals / Non-Goals

**Goals:**
- One source per fact: the repository files stay the source and the site imports them; rewritten content lives only in the site or `CONTRIBUTING.md`.
- GIFs for every catalog component with zero hand-kept lists.
- Keep ADR 0019's safety properties (isolation, allowlist, no user state) for every new scenario.

**Non-Goals:**
- Regenerating GIFs on site builds or pre-push (REQ-GIF-04); byte-reproducible GIFs.
- A scenario step that edits files (needed by a `--watch` restart demo).
- Any change to CLI commands, flags or the Showcase gallery's keys.

## Decisions

**1. Scan ADRs, keep slug overrides as data.** The importer reads `docs/adr/*.md`, keeps files whose `Status` is accepted (existing regex) and publishes them under `decisoes/`. The two historical slugs stay in a small override map so published links survive. Alternative: a list per ADR, rejected because it is the cause of the current gap. A status that starts with "accepted" counts, so ADR 0012 ("accepted, partially superseded") stays published; ADR 0020 is proposed and stays out. The selection is a pure function in `domain/documentation/reference/decisions.ts`; the importer only reads files and writes pages.

**2. Rewrite, then delete.** The six absorbed documents are deleted only in the task group that publishes their replacement, and `check-links` fails on links to removed files (REQ-DOC-12). `docs/CLI_STRUCTURE.mmd` is imported as a diagram instead of copied. `docs/ACP_WRAPPERS.md` is untouched and not imported.

**3. Scenarios for real output.** The planner replaces its two hard-coded argument checks with a fixed table of allowed scenarios (command, argv, input rule, expected exit class). `exitCode` becomes a number the table constrains per scenario, so the error example can expect a non-zero code. Showcase scenarios run with the built Showcase passed to the Host by the capture adapter through its development Addon variable; scenario files can never set environment or paths (ADR 0019 stays true). The workspace build adds `app/addons-examples` Showcase. Alternative: install the Showcase from Verdaccio, rejected because it adds registry state to an isolated run.

**4. Gallery demos are derived, not authored.** A pure function turns the Showcase catalog into one replay scenario per component: press `down` N times (N is the component's index), `enter` to focus the preview, a small per-component key script when the demo is interactive, then `q`. The gallery is unchanged, so no public command metadata changes. Catalog order and component names reach the docs project through the Showcase's built output (`dist`), read as data, never imported as source. Alternative: a `showcase gallery --component <name>` option. It reads better, but widens a public command for a documentation need and needs a Showcase release.

**5. GIFs live in `docs/media/`, not `app/docs`.** The ADR 0019 check applies to recordings under `app/docs`; GIFs are outputs of a different kind and are served from the repository root so a README can use a relative path. The site copies them into its static assets at build (one source). ADR 0021 records the exception (scenarios and recordings stay unversioned, GIFs are versioned) and the `agg` dependency. Alternative: build GIFs on every docs build, rejected because it makes every build depend on an external binary and a long run.

**6. `agg` is a manual optional tool.** `check-tools.mjs` gains an optional tier. `task docs:gifs` calls a script that checks `agg --version` first and stops with the installation page (REQ-GIF-04). Alternatives: pinned release download (more supply-chain code), `cargo install` (slow), Docker (first build slow); the user chose the manual route.

**7. GIF format.** `agg` flags: no `--no-loop` (infinite loop), a custom palette from the site's Catppuccin hex values, `--idle-time-limit 1.5`, `--last-frame-duration 2`, `--fps-cap 15` to keep files small. Terminal size is fixed at 100 columns by 28 rows, about 3:2 with default font and line height, tuned in task 6 against the content width. One size for all components so the grid is uniform.

**8. Completeness check at build, not content check.** The build compares catalog component names to `docs/media/components/*.gif`, failing on missing or orphan files and never reading bytes, because `agg` output may vary between runs. Freshness is the developer's responsibility via the task; the check catches omissions, not staleness. Alternative: store a hash of the scenario next to each GIF to detect staleness; deferred as it needs deterministic input.

**Planned pipeline** (becomes `flows/generate-component-gifs/generate-component-gifs.flow.mmd`):

```mermaid
flowchart TD
  A[E: read built Showcase catalog] --> B{D: catalog readable?}
  B -- no --> F1[F: catalog-unreadable]
  B -- yes --> C[P: derive one scenario per component]
  C --> D0[E: check converter installed]
  D0 --> D1{D: agg present?}
  D1 -- no --> F2[F: converter-missing]
  D1 -- yes --> E0[E: record each scenario in isolated PTY]
  E0 --> E1{D: expectations visible and exit ok?}
  E1 -- no --> F3[F: recording-rejected]
  E1 -- yes --> G[E: convert cast to GIF]
  G --> H{D: conversion ok?}
  H -- no --> F4[F: conversion-failed]
  H -- yes --> I[P: assert size uniform and landscape]
  I --> J[E: promote staged GIFs atomically]
```

Layers: domain holds the derivation and size check (`app/docs/src/domain/documentation/gifs/`); the flow in `application/documentation/flows/generate-component-gifs/`; outbound adapters do the catalog read, `agg` process, PTY and promotion; bootstrap wires the `docs:gifs` entry. This reuses the capture adapters and the atomic output path of `capture-examples`, so no second isolation code exists.

**Failure mapping** (docs tooling prints to stderr and exits non-zero; no `CliError`, because these are build tools, not CLI commands):

| Failure | Exit | Message | JSON |
| --- | --- | --- | --- |
| catalog-unreadable | 1 | names the Showcase `dist` path and the build task | none |
| converter-missing | 2 | names `agg` and its installation page | none |
| recording-rejected | 1 | names component, expected text and the reproduction command | none |
| conversion-failed | 1 | names component and the bounded, redacted `agg` stderr | none |
| missing or orphan GIF (build) | 1 | names each file and `task docs:gifs` | none |
| SIGINT | 130 | cleanup, previous GIFs kept | none |

**Lazy loading and contracts.** No CLI boot, lazy-loading, public contract or dependency-direction change. `app/docs` still imports no sibling source; it reads built outputs as data.

**FCIS exception.** None: derivation and size validation are pure; PTY, `agg`, filesystem and the Showcase read are outbound adapters.

## Risks / Trade-offs

- [Binary growth in Git: about 30 GIFs] → `--fps-cap`, idle limit and one palette keep each GIF small; the task group measures total size and fails above a stated budget.
- [Showcase interaction scripts rot when a demo changes] → the recording expectations fail naming the component; scripts live beside the derivation with unit tests.
- [Allowlist widening weakens ADR 0019] → a table of fixed scenarios, not patterns; each addition is reviewed code; Showcase env set by the adapter only.
- [README image paths break when a package is published to npm] → documented; the Showcase and `tui-components` are private-registry packages today.
- [`agg` output differs by version] → the installation note states the tested version (v1.9.0).
- [Deleting six docs breaks agent skills that cite them] → the link check covers `.agents/` and `AGENTS.md` too.

## Migration Plan

Land in group order, each group merged green. Deleted documents are removed only with their replacement. Roll back by reverting the group; no data or contract migrates. ADR 0021 starts as `proposed` and is accepted when the GIF group lands.

## Open Questions

- Exact per-component key scripts and the final terminal size are decided in task 6 from real recordings; neither changes specs or task breakdown.
