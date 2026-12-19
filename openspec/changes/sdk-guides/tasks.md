# Tasks

Applied after `component-guides`. Each task names the test written first.

## 1. TSDoc (app/api)

- [x] 1.1 Add English TSDoc to the exports and fields the SDK guides show in tables and do not yet have: `AddonContext`, `HeadlessContext`, `HeadlessModule`, `HeadlessOutput`, `CommandInput`, `ExecutionEnv`, the port interfaces and their handles/options, `CliError`, `CliErrorOptions`, `ErrorCatalogEntry`, envelopes, and the `sdk-testing` options and captures. Verify `pnpm run check` in `app/api` (REQ-GUIDE-04 via REQ-SDKG-05).

## 2. Captures for responses (app/docs)

- [x] 2.1 Red: `scenario.test.ts` accepts `showcase blocks --kind <kind>` for every block kind and `showcase errors --category <c>` with and without `--json` for each Showcase category with its exit code; rejects an unknown kind or category and a wrong exit code; first failing test "accepts showcase blocks --kind table". Green: raise `argv` max to 5 and generate the rows from two reviewed lists in `scenario.ts` (REQ-DOC-10).
- [x] 2.2 Add `app/docs/scenarios/respostas.yaml` with the scenarios; run `task docs:capture` under the memory cap and check each scenario validates; update the ADR 0019 command table wording if it lists commands (REQ-DOC-10).

## 3. Vocabulary checks (app/docs)

- [x] 3.1 Red: tests for the pure port list from a fixture `AddonContext` and for kebab mapping of kinds and categories; first failing test "lists the ports of AddonContext". Green: implement in `domain/documentation/reference/` (REQ-SDKG-01, REQ-SDKG-06).
- [x] 3.2 Red: integration test for the adapter that imports the built SDK from a temp directory and returns `BLOCK_KINDS` and `ERROR_CATEGORIES`, failing with the file name when it cannot. Green: implement and wire both checks into the build with `checkNamesMatch`; verify a missing and an orphan page fail the build naming them (REQ-SDKG-01, REQ-SDKG-06).

## 4. SDK guides (app/docs)

- [x] 4.1 Write `addons/sdk/` index and the guides for Addon and manifest, commands, handlers, views, errors, `Result`, decoding and the testing kit, each with an example under `examples/sdk/`, generated tables and reference links (REQ-SDKG-01, REQ-SDKG-05).
- [x] 4.2 Write one guide per port (`ui`, `auth`, `config`, `logger`, `telemetry`) with examples and tables; `auth` states the permission it needs and links Permissões (REQ-SDKG-01, REQ-SDKG-05).

## 5. Respostas (app/docs)

- [x] 5.1 Write the Respostas index (one handler, its human and `--json` outputs on success and failure, exit codes), `dados`, `envelopes` and `codigos-de-saida` (REQ-SDKG-02).
- [x] 5.2 Write one page per block kind (fields table, handler, captured output) and one per error category (how to create it, exit code, captured stderr and `--json`; `CANCELLED` without capture) (REQ-SDKG-06).

## 6. Programação funcional (app/docs)

- [x] 6.1 Write the "Por quê" page tying each reason to this CLI and its ADRs (0001, 0002, 0005, 0011, 0016) (REQ-SDKG-03).
- [x] 6.2 Write one page per practice (return `Result`; chain; wrap promises; decode at the edge; `readonly`; exhaustive `match`; effects through ports; testing pure code), each with a compiled example under `examples/fp/` importing from `@modular-cli/sdk` and the anti-pattern as text (REQ-SDKG-03).

## 7. Tutorials and navigation (app/docs)

- [x] 7.1 Trim `blocos.mdx`, `primeiro-addon.mdx` and `testes.mdx` to their walkthroughs with links to the new guides; update `addons/index.mdx` and `meta.json` so the path comes first and then Componentes TUI, SDK, Respostas and Programação funcional (REQ-SDKG-04, REQ-DOC-08).

## 8. Verification

- [x] 8.1 `openspec validate sdk-guides --strict`; check GLOSSARY for any missing term used by the pages.
- [x] 8.2 Run `task check`, `task docs:build` and `task docs:verify` one at a time under the memory cap; record commands, results, `Memory peak` and the added capture time in the PR. Results (WSL, `systemd-run` cap 10G, 4 CPUs, one at a time): `pnpm run check` in `app/api` passed (peak 481M); `task check` passed (peak 1.2G, 3m37s); `task docs:capture` validated 29 scenarios (peak 1.2G, 21s); `task docs:build` passed with the new checks and the link check (peak 5.1G, about 1m); `task docs:verify` passed (peak 1.1G, 12.7s for 29 scenarios, 23 of them new).
- [x] 8.3 Walk SDK, Respostas and Programação funcional in the exported site under a base path with external requests blocked; search finds a port, a block kind and a category by name. Built with `DOCS_BASE_PATH=/modular-cli` and served by the local preview; checked SDK ports, Respostas (a block page, an error page, the CANCELLED page) and a Programação funcional practice with headless Chromium and every host but localhost unresolvable: the pages load with their terminal captures, and the search index has entries for `Porta telemetry`, `Bloco keyValue`, `Erro NOT_FOUND`, `Erro CANCELLED` and `Programação funcional`.

## Workflow follow-up

- Branch from `origin/main` after `component-guides` is merged (`docs/sdk-guides`); after archiving, push with `git push -u origin docs/sdk-guides:docs/sdk-guides` and open a PR to `main`.
