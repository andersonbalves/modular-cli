# Verification record (task 9.1)

Run on 2026-12-11 in `app/api` on branch `feat/workspace-foundation`, against the local Verdaccio registry (`http://localhost:48873`).

| Step | Command | Result |
| :--- | :--- | :--- |
| Project gates | `task check` (in `app/api`: `pnpm run check`) | exit 0: `oxfmt --check` clean, `oxlint` clean, `tsc --noEmit` clean, `boundaries: ok (103 modules)`, `check-project-refs: ok (3 manifests)`, 38 test files / 322 tests passed, coverage lines 99.73%, branches 95.16%, functions 99.56% (thresholds: 90% global, 95% in `domain/` and `*.state.*`) |
| Surface snapshots | part of `test:coverage` (`packages/sdk/test/surface.test.ts`, `packages/tui-components/test/surface.test.ts`) | passed; snapshots in `packages/*/test/__surface__/` |
| Publish | `task dev:sync-api` | exit 0: `@modular-cli/sdk@0.1.0-dev.20261211T231911802Z` and `@modular-cli/tui-components@0.1.0-dev.20261211T231911802Z` under tag `dev`; core and addons-examples declare neither package yet, so nothing else changed |
| Contract smoke | `pnpm run contract-smoke` (`node scripts/contract-smoke.ts`) | exit 0: temp project outside the repository installed both packages at the version above from the registry; `tsc --noEmit` with `skipLibCheck: false` and the 6 addon tests passed; after removing the `defineAddon` export from a private copy of the installed SDK the type check failed, as required |

## Deviations from the design

- **D1 file names:** `tui/runtime/mount-tui.tsx` and `render-to-string.tsx` use JSX, so they are `.tsx` instead of `.ts`. `domain/execution/headless-output.ts`, `domain/manifest/issue.ts` and `tui/providers/{TerminalProvider,use-cancelable-action}` were added; the design layout did not list them.
- **D4 pipeline order:** an unsupported numeric `apiVersion` is reported before any shape issue, so a manifest from a future contract version gets `UNSUPPORTED_API_VERSION` instead of a list of shape errors it may legitimately have.
- **Namespace without `commandPrefix`:** REQ-ADDON-07 does not say what applies when `commandPrefix` is absent; the validator uses the addon `id` as the prefix (documented on `AddonManifest.commandPrefix`).
- **Relative imports use `.js`:** package sources import `./x.js`. With `.ts` extensions TypeScript 7 copies the extension into the published `.d.ts` files, which consumers cannot resolve.
- **`@types/node` in `sdk`:** the `AuthPort` contract uses the global `Response`, `RequestInit` and `URL` types and the testing kit uses `node:async_hooks`; `types: ["node"]` is set in the package `tsconfig.json`, and consumers need `@types/node` or the DOM lib.
- **`prepack` build:** both packages build in `prepack` so `pnpm publish` never ships a stale or missing `dist/`.
- **Smoke isolation:** pnpm 12 ignores `storeDir`/`cacheDir` in `.npmrc` and workspace files for this case and its age gate hides packages published seconds ago, so the smoke passes `pnpm_config_store_dir` and `pnpm_config_cache_dir` through the environment and sets `minimumReleaseAge: 0` in the temp project only.
- **Gherkin:** none, as recorded in design.md (the api project has no executable host).
