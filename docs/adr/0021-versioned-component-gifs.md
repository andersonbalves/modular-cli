# ADR 0021 — Versioned component GIFs

- **Status** — proposed
- **Date** — 2026-12-19

## Context

ADR 0019 keeps recordings out of Git because a recording is a build product that goes stale. A GIF is different in one respect: it must work in plain Markdown (the READMEs of the Showcase and of the TUI components, and the repository pages on GitHub), where there is no build and no site. The site also wants one demo per public TUI component, without a person recording each one by hand.

## Decision

- **GIFs are versioned in `docs/media/`, as a scoped exception to ADR 0019.** Only the final GIFs are committed. Casts and intermediate files are never versioned and stay in the staging directory of each run.
- **They are generated, never edited.** `task docs:gifs` derives one scenario per public component from the Showcase catalog, records it through the existing capture adapter in the same isolated workspace, converts the cast with `agg` and promotes the result atomically; a failure or SIGINT (exit 130) keeps the previous files.
- **`agg` is an optional tool, installed by hand** by whoever regenerates the GIFs. `scripts/check-tools.mjs` reports it in an optional tier without failing, and `task docs:gifs` stops with a message naming `agg` and where to install it. Building the site, `task check` and every gate work without `agg`.
- **The build checks completeness, not bytes.** It fails when a catalog component has no GIF or a GIF has no component. It never regenerates and never compares bytes, because the same cast can encode to different bytes between `agg` versions.
- **One size, loop forever.** Every GIF has the same landscape size (100 x 28 cells) and loops without end; the page reserves its height and offers a play control under `prefers-reduced-motion`.

## Consequences

- A GIF can be stale: the catalog check finds a missing or orphan file, not a changed look. Regenerate GIFs in the pull request that changes a component.
- The repository grows with every regeneration, so the budget for `docs/media/` is recorded in each pull request and the hook limit of 500 KB per file applies.
- Only people who regenerate GIFs install `agg`; nobody else needs it.

## Alternatives considered

- **Generate in the build** — makes every build depend on `agg` and on a long capture, and the GIFs would not exist in plain Markdown.
- **Host the GIFs elsewhere** — adds an external request to a site that must work offline, and breaks the repository pages.
- **Record by hand** — drifts silently with every component change.
