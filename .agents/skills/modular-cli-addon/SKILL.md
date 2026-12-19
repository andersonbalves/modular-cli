---
name: modular-cli-addon
description: Write or change an addon for modular-cli (the @modular-cli/sdk contract) — manifest, defineAddon / defineCommand, lazy loaders, headless handlers, Ink TUI views, permissions, tests, publishing. Use when the task mentions an addon or plugin for this CLI, app/addons-examples, modular-cli manifest, defineCommand or MODULAR_CLI_DEV_ADDONS.
---

# Writing a modular-cli addon

This is the product layer. First load `flow-first-fcis` (rules and workflow) and `flow-first-fcis-typescript` (TypeScript idiom); everything here is what is specific to this CLI.

An addon is an npm package whose default export is a manifest. It depends on `@modular-cli/sdk` and `@modular-cli/tui-components` only, never on `engine` or `module-api`. It reaches the outside world through the context it receives: `HeadlessContext` (with `ui`) in a handler, `AddonContext` in a view. It never declares `@modular-cli/ui-core`.

The contract is the exports of `@modular-cli/sdk` (`app/api/packages/sdk/src/index.ts`) and the specs in `openspec/specs/`. When this skill and they disagree, they win.

## Worked examples

Copy the shape of `app/addons-examples/packages/skills` (headless + TUI) or `packages/devin` (view-only command, `spawn` permission, config, an ACP agent wrapped with the example library `@modular-cli/acp-kit`). For `auth.fetch`, the smallest example is the acceptance fixture `app/core/acceptance/fixtures/lifecycle/sessoes`. Inside this repository, start from them rather than from `modular-cli init addon`, which generates a standalone project with its own toolchain.

For the look of a command, `app/addons-examples/packages/showcase` is the visual reference ([README](../../../app/addons-examples/packages/showcase/README.md)): `showcase gallery` shows every `tui-components` component with its props, in both themes, with and without color, at several widths, and `showcase blocks` and `showcase progress` show every presentation block and `ui` behavior as the Host draws them. Check there before inventing a layout.

## Where this differs from the generic layout

- A command that only reads input, decides and returns needs no `application/` folder. Once it orchestrates effects, add `application/<flow>/` with `<name>.flow.ts`, `<name>.flow.mmd` and a `README.md`.
- Name handler files `<addon>.handlers.ts` (never generic `handlers.ts`, `flow.ts`, `flow.mmd` or `flows.ts`; enforced by `flow-naming` / REQ-GATE-17).
- `domain/` may return `Result<T, CliError>` directly (`CliError` is plain data from the SDK), so the handler and the view share one failure mapping.
- Requirement IDs come from the OpenSpec change; without one, use `REQ-<ADDON>-NN` and list them in the package `README.md`.
- Keep files flat in `tui/` and `adapters/inbound/` while there is one screen; give each screen its own folder from the second on.

## Workflow

1. **Contract.** Fix id, `commandPrefix`, command paths, options, failure codes and permissions. Done when every command has its success output and each failure's category and code. Read [contract.md](references/contract.md) and [errors-and-output.md](references/errors-and-output.md).
2. **Core.** Test-first, pure decisions and decoders in `src/domain/`.
3. **Shell.** Handlers in `src/adapters/inbound/<addon>.handlers.ts`, views in `src/tui/`, test-first with the testing kit. Read [ports.md](references/ports.md), [testing.md](references/testing.md) and, for screens, [tui.md](references/tui.md).
4. **Manifest.** `src/index.ts` with `defineAddon`; every loader is a dynamic `import()`.
5. **Gates.** In `app/addons-examples`, `task check` passes.
6. **Run it.** Build and execute every command through the CLI: [dev-loop.md](references/dev-loop.md). Done when each command's real output and exit code were observed, one failure path included.
7. **Ship** (only when asked): [distribution.md](references/distribution.md).

## New package in `app/addons-examples`

```text
packages/<id>/
├── package.json      # "@modular-cli/addon-<id>", version 0.1.0; copy from packages/skills
├── tsconfig.json     # extends ../../tsconfig.base.json, builds src/ to dist/
├── AGENTS.md         # agent guide (English)
├── README.md         # PT-BR
└── src/
    ├── index.ts      # manifest
    ├── index.test.ts
    ├── domain/
    ├── adapters/inbound/
    └── tui/
```

Then add the package name to `expectedNames` in `test/manifests.gate.test.ts`, list it in `app/addons-examples/AGENTS.md` and `README.md`, and run `pnpm install` (commit the updated lockfile) (needs `task registry:up`; if the SDK version is missing from the registry, `task dev:sync-api`, both from the repository root).

## Checklist

- [ ] Importing the manifest loads no handler, view, `ink` or `react`.
- [ ] Every command path starts with `install`, `list`, `init`, `uninstall`, `update` or the addon's prefix.
- [ ] Handlers return `Result` / `ResultAsync`; expected failures are `CliError`, never thrown.
- [ ] Human output is `blocks` (no ANSI, no `console`, no `process.stdout`); waits use `context.ui`.
- [ ] `ok`, `err`, `ResultAsync`, `match` are imported from `@modular-cli/sdk`.
- [ ] Human text (summaries, messages, hints) is PT-BR; codes are `UPPER_SNAKE_CASE`.
- [ ] `--json` output carries everything a script needs in `data`.
- [ ] Every TUI command also works headless, or is deliberately view-only (fails with `TUI_REQUIRED` off a terminal).
- [ ] `@modular-cli/*`, `react`, `ink` are `peerDependencies`.
- [ ] No install scripts.
