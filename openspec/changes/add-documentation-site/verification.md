# Verification

Recorded on 2026-12-17 at `92f622c`, linux-x64 (WSL2). Node 26.15.0, pnpm 12.18.0, OpenSpec 2.4.1, Chromium (headless, CDP) for the site review. Verdaccio up at `localhost:48873`.

## Integration checks

| Command | Result | Cost |
| --- | --- | --- |
| `task check` (at `83f26ed`) | exit 0. api 331 tests; core 1023 passed, 10 skipped; addons-examples 105; docs 9; `Validated: hello-say, hello-ask`; traceability 171 active IDs, 162 with evidence, 0 blocking | 124 s |
| `task docs:check` (at `92f622c`, after the viewer fix) | exit 0. docs 9 tests; `Validated: hello-say, hello-ask` | 15 s |
| `DOCS_BASE_PATH=/modular-cli task docs:build` | exit 0, link check passed, export promoted | 81 s |
| `openspec validate add-documentation-site --strict` | valid | — |

A fresh worktree needs `pnpm --dir app/api run build` before `task check`: the api typecheck resolves `@modular-cli/sdk` through its `dist`. Not caused by this change.

## Push verification (REQ-GATE-17)

`scripts/prek-wrapper.mjs` was driven with Git ref-update lines and a stub `prek` that prints `MODULAR_CLI_PUSH_TIPS`; the real hook ran through the wrapper with `prek run --hook-stage pre-push docs-scenarios --all-files`. Hooks were not installed in the shared Git directory.

| Case | Result |
| --- | --- |
| First push (remote `0000…`) | tip verified |
| Multi-ref with a duplicate tip and a non-HEAD tip | two distinct commits verified once each |
| Annotated tag object | resolved to its commit |
| Deletion only | no tips, no capture, hook passed |
| Unknown object / malformed line | exit 1 with the offending object or line |
| Hook without the wrapper | exit 1, names `task setup` and `task docs:verify -- --revision HEAD` |
| Dirty checkout (scenario edited locally), `task docs:verify -- --revision HEAD~1` | passed: the archived revision was verified, not the working tree |
| Verifier code changed locally, `task docs:verify` | exit 1, "documentation verifier differs from the outgoing revision" |
| Stale scenario in an unreferenced commit (extra expectation) | exit 1, `hello-say: expected state 2 was not observed`, reproduction command with the commit |
| Edited expectation in the working tree, `task docs:capture` | exit 1, `scenario source: command or input is not allowed` (planner allowlist) |
| Real hook through the wrapper | passed in 8.5 s; deletion only passed without capture |

## Cost

| Run | Cost |
| --- | --- |
| `task docs:verify`, empty pnpm store (`XDG_DATA_HOME` pointed to an empty directory) | 11.3 s, 360 MB store filled |
| `task docs:verify`, same store again | 8.6 s |
| `task docs:verify`, developer store | 9.2 s |
| `task docs:build` | 72–81 s |

Measuring showed that pnpm 12 ignores `npm_config_store_dir`, so every capture used a store under its temporary HOME and never reused downloads. Fixed in `217b207` with `pnpm_config_store_dir`; the numbers above are after the fix.

## Failure and recovery

| Case | Result |
| --- | --- |
| Two concurrent `capture` runs, SIGINT to one after 6 s | interrupted run exit 130 (`api: install: interrupted`), its workspace removed; the other exit 0; no `.capture-*` or staging directory left; `app/docs/generated` complete |
| Registry unavailable | code review: `local registry unavailable at localhost:48873; start it with task registry:up` before any build (Verdaccio was not stopped) |
| Broken diagram | code review: render failure keeps the source and shows "Não foi possível renderizar este diagrama"; no broken diagram exists in the content |

## Guides

The "Primeiro Addon" guide was followed in a scratch directory with a temporary CLI home: `init addon`, development SDK and TUI versions from the `dev` tag, build, test, `npm pack --dry-run`, `npm publish` to `localhost:48873`, `addon install --trust`, `addon list` and `meuaddon --help` all succeeded. The version was bumped before publishing because the registry already held `0.1.0` from an earlier run.

## Site review

Headless Chromium against `task docs:preview` with `DOCS_BASE_PATH=/modular-cli`, every request outside `localhost` blocked.

| Check | Result |
| --- | --- |
| Landing offers Documentação, Desenvolvimento de Addons, Referência, Arquitetura; `lang="pt-BR"` | pass |
| Theme select switches Catppuccin Latte → Mocha background | pass |
| Deep link under the prefix, section navigation | pass |
| Local search returns results | pass |
| Generated command reference (23 commands) and TypeDoc SDK page | pass |
| Static terminal shows the captured greeting, command copy buttons present | pass |
| asciinema replay loads locally and shows the Ink prompt and greeting in order | pass |
| Mermaid: zoom, reset, fit, fullscreen enter/leave, arrow keys, touch pinch, page scroll kept | pass |
| Mermaid: source copy; SVG and PNG download in light and dark | pass |
| Sanitized SVG has no script, event handler or link | pass |
| External requests / failed resources / JS errors | none, except the browser's own `/favicon.ico` outside the prefix |

The review found two viewer defects, fixed in `92f622c`: node labels were missing because Mermaid 11 ignores `flowchart.htmlLabels` and the sanitizer removed the resulting `foreignObject`, and the PNG export came out 60×150 px. The initial view also cropped tall diagrams; it now fits the whole diagram.

Not covered by the automated review: visual polish across browsers and real touch devices.

## Follow-up: site shell

Reported after the review above: the site looked broken. Two causes, fixed in later commits:

- `app/docs` had no PostCSS config, so the Tailwind and Fumadocs CSS was never compiled (`sr-only` labels showed as text). Fixed in `fb60a2e`.
- The shell, sidebar and search were hand-built and plain. The site now uses Fumadocs `HomeLayout`, `DocsLayout` with one sidebar tab per section, `DocsPage` with a table of contents, the search dialog over the static index, the theme switch and the Catppuccin preset. Terminal examples got a window frame, prompt and icon copy button; the replay uses a Catppuccin asciinema theme. The font stack drops emoji fonts, which widened word spacing on Linux. The link check now ignores React 19 `<style href>` deduplication keys.

Rerun after the change, with `DOCS_BASE_PATH=/modular-cli` and without: `task docs:build` exit 0, the 22 site checks and the 10 interaction checks above all pass (wheel scrolling is now measured over the diagram, since the sidebar is fixed).
