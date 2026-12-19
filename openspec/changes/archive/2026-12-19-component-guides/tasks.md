# Tasks

Order follows the projects' dependency (api → addons-examples → docs). Each task names the test written first.

## 1. TSDoc in the public packages (app/api)

- [x] 1.1 Add English TSDoc (with `@defaultValue` where a default exists) to every prop of every props type exported by `tui-components` (`*Props`, `SelectItem`, `TaskListItem`, `DataTableColumn`, `TreeNode` and the like); comments only, no type or output change. Verify `pnpm run check` in `app/api` passes and `renderToString` snapshots are unchanged (REQ-GUIDE-04, REQ-VIS-05 unchanged output).
- [x] 1.2 Add English TSDoc to the fields of the SDK types guides will show: `CommandDefinition`, `CommandArg`, `CommandOption`, `AddonManifest`, `TuiViewProps`, `PermissionDeclaration`, `SessionRequirement` and the block types of `blocos.mdx`. Verify `pnpm run check` in `app/api` (REQ-GUIDE-04).

## 2. `showcase demo` (app/addons-examples)

- [x] 2.1 Red: `demo.state.test.ts` for the pure `demoExitKey` (`esc` exits everywhere, `q` exits except in `TextInput`); first failing test "esc exits every demo". Green: implement `tui/demo.state.ts` (REQ-SHOW-10).
- [x] 2.2 Red: `DemoView.test.tsx` with `ink-testing-library`: renders only the named demo with its title and the `esc sair` hint, `↓`/`Enter` reach `SelectList`, `esc` calls `onExit(0)`, `q` types in `TextInput`; first failing test "renders only the named demo". Green: `tui/DemoView.tsx` (REQ-SHOW-10).
- [x] 2.3 Red: handler tests for `demoHandler` (unknown name → `VALIDATION/UNKNOWN_COMPONENT`, exit 2, names listed in message and `details`; known name headless → `VALIDATION/TUI_REQUIRED`) and `index.test.ts` (seven commands; `showcase demo` declares one required arg, both loaders and a `resolveMode` that answers `tui` only for a catalog name). Green: register the command and handler (REQ-SHOW-02, REQ-SHOW-10).
- [x] 2.4 Red: `catalog.test.ts` expects components' `where` to be `showcase demo <Name>`. Green: update `domain/catalog.ts`; update the README traceability table (REQ-SHOW-02 seven commands, REQ-SHOW-10) and the Showcase `AGENTS.md` if it lists commands.
- [x] 2.5 Update `app/core/acceptance/features/vitrine-de-componentes.feature`: catalog contains `showcase demo Stack` (@REQ-SHOW-02); `showcase demo Nope --json` fails with category `VALIDATION` and exit 2 (@REQ-SHOW-10); `showcase demo SelectList` with `CI=true` fails with `TUI_REQUIRED` (@REQ-SHOW-10). Verify with the acceptance run after publishing the Showcase dev version.
- [x] 2.6 Run `pnpm run check` in `app/addons-examples` under the memory cap; record command and result. Ran through `pnpm run publish:dev` (build, check, publish) under `systemd-run … MemoryMax=10G taskset -c 0-3`: 47 files, 295 tests passed, coverage 99.75 % statements and 100 % lines, memory peak 555 MB.

## 3. Generated type tables (app/docs)

- [x] 3.1 Red: `type-table.test.ts` for the pure `typeTableRows` against a small TypeDoc fixture: interface rows (name, type, required, default, description, link), generic props, function export resolves its first parameter's props, `unknown-export`, `no-properties`, `missing-descriptions` naming each property; first failing test "lists the properties of an interface". Green: `domain/documentation/reference/type-table.ts` (REQ-GUIDE-03, REQ-GUIDE-04).
- [x] 3.2 Red: markup tests for `<ApiTypeTable package name />` and `<ComponentProps component />` (renders the rows; throws naming the export on error). Green: the two server components; register them in the MDX component map (REQ-GUIDE-03).
- [x] 3.3 Show `<ComponentProps>` on the API reference page of every `tui-components` component, next to the signature; verify on `SelectList` (REQ-DX-07).
- [x] 3.4 Replace hand-written field tables with `<ApiTypeTable>` where the fields are an SDK type: `blocos.mdx` (block types), `primeiro-addon.mdx`/`tui.mdx` (`CommandDefinition`, `TuiViewProps`), `permissoes.mdx` (`PermissionDeclaration`, `SessionRequirement`). Keep tables that are not a type (exit codes, permission matrix). Verify `task docs:build` (REQ-GUIDE-03).

## 4. GIFs from `showcase demo` (app/docs)

- [x] 4.1 Red: `trim-leading-blank.test.ts` and `.pbt.test.ts` (first kept event paints text, timestamps start at 0, final screen unchanged, earlier bytes kept); first failing test "drops the empty frames before the first paint". Green: `domain/documentation/gifs/trim-leading-blank.ts` (REQ-GIF-03).
- [x] 4.2 Red: update `gif-scenarios.test.ts`/`.pbt.test.ts`: component scenarios run `showcase demo <Name>` and never walk the gallery; the overview walks every component in catalog order; first failing test "records the component alone with showcase demo". Green: update `gif-scenarios.ts` and `describeKeys` (REQ-GIF-01, REQ-GIF-02).
- [x] 4.3 Apply the trim in `generate-component-gifs.flow.ts`; update `generate-component-gifs.flow.mmd` and the README traceability table to the design pipeline; fix the requirement IDs cited in comments and tests (`REQ-GIF-05` completeness, `REQ-GIF-06` placement).
- [x] 4.4 Run `task docs:gifs` under the memory cap; check by contact sheet that each GIF shows only its component from the first frame and the overview covers every component; each file under 500 KB; commit `docs/media/**` and record sizes (REQ-GIF-01..03). Ran under `systemd-run … MemoryMax=10G taskset -c 0-3` (1 min 34 s, memory peak 1.2 GB): 17 GIFs, 245 KB in all; components 5.0–12.5 KB each (largest `progress-bar.gif`), `gallery.gif` 124 KB, 983×560, 20.6 s. Contact sheets: every first frame shows only the component; the overview selects all 16 components in order, toggles the theme and leaves.

## 5. Component guides (app/docs)

- [x] 5.1 Red: generalize the media rule into `checkNamesMatch` with tests (missing and orphan, by kebab name, ignores other extensions). Green: implement; run the guide check in the build next to the media check, naming component or page (REQ-GUIDE-01).
- [x] 5.2 Add `app/docs/examples/components/` with one compilable example per component, a `tsconfig.json`, the build step that type-checks them in the isolated workspace against the built `sdk` and `tui-components`, and `<ExampleCode file />`; Red first: an example with a type error fails the build naming the file (REQ-GUIDE-02).
- [x] 5.3 Write `content/docs/addons/componentes/index.mdx` (summary table, gallery overview) and one guide per catalog component: purpose, when to use and when not, example, keys, GIF, `<ComponentProps>`; `meta.json` in catalog order; link the group from `addons/index.mdx`, `addons/tui.mdx` and `addons/showcase.mdx` (REQ-GUIDE-01, REQ-GUIDE-02, REQ-GIF-06).
- [x] 5.4 Show the GIF on the guide pages and keep it on the reference pages; verify the 390 px layout, reduced motion and blocked external requests with a headless browser (REQ-GIF-06, REQ-DX-11). Checked the `SelectList` guide with headless Chromium at 390 px, `--force-prefers-reduced-motion` and every host but localhost unresolvable: content fits (code scrolls inside its block), the GIF waits behind its play control, the page loads complete.

## 6. Verification

- [x] 6.1 `openspec validate component-guides --strict`; confirm no GLOSSARY term or ADR is needed (ADR 0021 unchanged in substance).
- [x] 6.2 Run `task check`, `task docs:build`, `task docs:verify` and the Showcase acceptance scenarios one at a time under the memory cap; record commands, results and `Memory peak` in the PR. All under `systemd-run … MemoryMax=10G MemorySwapMax=0 taskset -c 0-3`: `task check` passed (core 278 files/1745 tests, addons-examples 47/295, api, 3 min, peak 1.2 GB); `task docs:build` passed (1 min 24 s, peak 4.7 GB); `task docs:verify` passed (13 s, peak 1.1 GB); `app/docs` vitest 24 files/117 tests (peak 252 MB); acceptance after publishing the Showcase dev version: 146 scenarios/1133 steps passed (5 min, peak 947 MB).
- [x] 6.3 Walk the Componentes TUI group in the exported site under a base path with external requests blocked: navigation order, each guide's GIF and props table, search finds a component by name. Built with `DOCS_BASE_PATH=/modular-cli` and served by `scripts/preview.mjs` (fixed to serve `.gif` as `image/gif`; it sent `application/octet-stream` with `nosniff`): the group follows TUI in catalog order, all 16 guides show their GIF, example and props, the index shows the overview with hosts other than 127.0.0.1 blocked, and the static search index holds every guide.

## Workflow follow-up

- Branch: `docs/component-guides` is stacked on `docs/enrich-documentation` (PR #27); rebase onto `origin/main` after #27 merges, before applying.
- After archiving: commit everything, `git push -u origin docs/component-guides:docs/component-guides`, `gh pr create --base main`.
