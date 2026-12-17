# Tasks

## 1. Static site and contracts

- [x] 1.1 REQ-DOC-01/02/03/04/05, REQ-DEV-08/09/11, REQ-GATE-17 — Bootstrap the private pnpm project and keep the existing CLI acceptance suite independent. Use focused unit tests for components and deterministic logic where useful; documentation does not require BDD, TDD or E2E tests.
- [x] 1.2 REQ-DOC-01 — Implement Next static export, Fumadocs MDX, Tailwind Catppuccin themes, landing page, four tabs, PT-BR locale, changelog and offline assets.
- [x] 1.3 REQ-DOC-04 — Implement lazy Mermaid SVG viewing with zoom, pan, fit, reset, fullscreen, copy and SVG/PNG download.

## 2. Terminal pipeline

- [x] 2.1 REQ-DEV-11, REQ-DOC-05 — Implement pure plans and validation for scenario decoding, forbidden input, secret rejection and event ordering, with focused unit tests for deterministic behavior.
- [x] 2.2 REQ-DEV-08/11 — Build isolated revision inputs in api → core → addons-examples order as needed and implement cleanup, bounded diagnostics and deadlines.
- [x] 2.3 REQ-DOC-05, REQ-DEV-11 — Add versioned scenarios, stream capture, Ink PTY driver and asciicast serialization. Ignore and reject tracked generated recordings.
- [x] 2.4 REQ-DOC-05 — Implement Terminal static and replay modes with local Shiki and asciinema assets.

## 3. Reference and guides

- [x] 3.1 REQ-DOC-03 — Implement pure reference mapping and focused unit tests, then public manifest, help and TypeDoc adapters.
- [x] 3.2 REQ-DOC-02/04 — Write PT-BR user, Addon, reference and contributor pages from the design, run Hello through test publication and import reviewed diagrams, glossary and ADRs.

## 4. Repository workflow and evidence

- [x] 4.1 REQ-DEV-09/11, REQ-DOC-01 — Wire setup, project hooks, docs:dev, docs:capture, docs:build, docs:preview, docs:check and task check. Publish only complete local exports.
- [x] 4.2 REQ-GATE-17 — Handle first push, non-HEAD, dirty checkout, multi-ref, deletion, invalid scenario and manual parity. Wire root prek and docs:verify without bypassing existing checks. Measure warm and cold runs.
- [x] 4.3 REQ-DOC-01/02/03/04/05, REQ-DEV-08/09/11, REQ-GATE-17 — Reconcile flow.mmd, flow README and applicable unit-test evidence. Update setup README, GLOSSARY.md where needed, docs/ROADMAP.md, ADRs and project inventory.
- [ ] 4.4 REQ-DOC-01/02/03/04/05, REQ-DEV-08/09/11, REQ-GATE-17 — Review the documented failure cases and recovery. Run task check, docs verification and build, applicable unit tests and strict OpenSpec validation; manually review site interactions. Record exact commands and results.
