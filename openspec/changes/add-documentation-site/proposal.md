# Proposal

## Why

Users and Addon authors need a single place to learn the CLI and verify what commands actually display. Handwritten transcripts drift when the Host, Ink views or headless formatters change.

## What Changes

- Build a static PT-BR site in `app/docs` with Fumadocs, Next.js, Catppuccin, searchable guides, generated reference and interactive Mermaid diagrams.
- Commit terminal scenarios only. Validate fresh headless and Ink captures before push and regenerate them for every site build.
- Deliver the site incrementally, starting with the shell, viewer and real Hello demonstrations, then complete the four sections.
- Non-goals include hosting, deployment, live shell access, translated editions, historical version snapshots and changes to CLI behavior.

## Capabilities

### New Capabilities

- `documentation-site` — Public navigation, reference, diagrams and faithful terminal demonstrations.

### Modified Capabilities

- `development-workflow` — Integrate docs setup, isolated capture, export and aggregate checks.
- `quality-gates` — Add repository-wide pre-push verification of terminal scenarios.

## Impact

Risk level is rules. The private docs project adds build dependencies and push latency. Root tasks consume outputs from app/api, app/core and app/addons-examples. Existing addons require no migration. SDK, TUI components, manifest apiVersion, permissions, exit codes and JSON contracts stay unchanged.

Use CLI, Host, Addon and SDK from GLOSSARY.md. Extend ADRs 0004, 0007 and 0011 with proposed ADRs for static documentation architecture and reproducible terminal capture.
