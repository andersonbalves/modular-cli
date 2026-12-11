# Verification record (task 9.2)

Run on 2026-12-11 in a fresh `git clone` of branch `feat/workspace-foundation` (commit `7775ab8`), with a local bare repository as `origin`. Docker registry container removed beforehand.

| Step | Command | Result |
| :--- | :--- | :--- |
| Setup | `task setup` | exit 0: `tools: ok`, registry healthy, 3 projects installed, hooks `pre-commit`, `commit-msg`, `pre-push` installed |
| Tools missing | `PATH` without `task`, `node scripts/check-tools.mjs` | exit 1: `error: Task not found (required: 3.40.0 or newer)`, nothing changed |
| Aggregate check | `task check` | exit 0: api 81 tests, core 76, examples 76; every gate passed |
| Sync | `task dev:sync-api` | exit 0: published `@modular-cli/sdk` and `@modular-cli/tui-components` at `0.1.0-dev.<UTC stamp>` under tag `dev` |
| Bad message | `git commit -m "updates"` | rejected by commitlint: type, scope and subject may not be empty |
| Unformatted file | commit of `export const   z = 1` | oxfmt rewrote the file and failed: `files were modified by this hook` |
| Good commit | `git commit -m "feat(api): e2e probe"` | pre-commit hooks of `app/api` and repository hygiene passed; core and examples hooks skipped |
| Push, untested source | `git push` | blocked: `Coverage for lines (0%) does not meet global threshold (90%)`; core and examples hooks skipped |
| Push, failing test | `git push` | blocked: `tests with coverage thresholds` failed, failing test named |
| Push, covered | `git push` | exit 0: coverage, boundaries and project-ref hooks passed for `app/api` only |

## Deviations from the design

- **D7 consumer update:** `pnpm up @modular-cli/sdk@dev` does not re-resolve a dist-tag already recorded in a lockfile. `task dev:sync-api` passes the exact published `-dev.` version, and only for packages the consumer project declares (pnpm refuses explicit versions for anything else). Consumer manifests that declare the dependency therefore carry the exact prerelease version while it is in use.
- **Registry `latest` tag:** Verdaccio assigns `latest` to the first published version when none exists, so `latest` may point to a `-dev.` prerelease in the local registry. Consumers must use the `dev` tag or exact versions.
- **Consumers have no `@modular-cli/sdk` dependency yet:** `sdk-foundation` and later changes add them; the sync flow was verified with a temporary dependency in `addons-examples` (reverted).
- **Hook tests use a local bare remote**, not the GitHub remote; nothing was pushed to GitHub.
