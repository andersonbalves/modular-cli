# Watch supervisor

`modular-cli --watch <command...>` runs the command in a child process from the same entry, watches the development Addon directories and restarts the child when they change. The supervisor never reads stdin and writes only PT-BR status lines to stderr; the child keeps the terminal, stdout and stderr (ADR 0017).

- Spec: `openspec/changes/add-watch-mode/specs/{watch-mode,command-dispatch}` (merged into `openspec/specs/` on archive)
- Flow: [watch.flow.mmd](watch.flow.mmd)
- Pure core: `src/domain/watch/` (`debounce`, `watch-state`, `watch-plan`, `watch-lines`); ports in `watch-ports.ts`
- Adapters: `src/adapters/outbound/watch/` (`fs-watcher`, `spawner`, `terminal`); composition in `src/bootstrap/watch-main.ts`
- Acceptance feature: `app/core/acceptance/features/observar-alteracoes.feature`

## External contract

| Condition | Result |
|---|---|
| `--watch` is not the first argument | passed to the command; no supervisor (REQ-CMD-11) |
| `CI` set | `VALIDATION/WATCH_IN_CI`, exit 2, no child |
| No development directory and no extra root | `VALIDATION/NOTHING_TO_WATCH`, exit 2, no child |
| Child exits with any code, or fails to load | `Comando finalizou com código N. Aguardando alterações...`, keeps watching |
| Watched file changes | one restart after 300 ms of quiet, naming the first path |
| Ctrl+C while a child runs | recorded; the supervisor waits after the child ends |
| Ctrl+C while waiting | exit 0 |
| Second Ctrl+C within one second | exit 130, any child stopped |
| Watcher error or missing root | warning, polling at `MODULAR_CLI_WATCH_INTERVAL` or 1000 ms |

## Traceability

| Requirement | Flow path | Evidence |
|---|---|---|
| REQ-WATCH-01 | D → E | `watch.flow.test.ts`, `watch-main.test.ts`, `spawner.test.ts`, `watch.process.int.test.ts` (JSON stdout), acceptance feature |
| REQ-WATCH-02 | C | `watch-plan.test.ts`, `fs-watcher.test.ts`, `fs-watcher.int.test.ts`, acceptance feature |
| REQ-WATCH-03 | G → H | `debounce.test.ts`, `debounce.pbt.test.ts`, `spawner.int.test.ts`, `watch.flow.test.ts` |
| REQ-WATCH-04 | I → J | `watch-state.test.ts`, `watch.flow.test.ts`, `watch.process.int.test.ts` (broken build) |
| REQ-WATCH-05 | B → F1, F2 | `watch-plan.test.ts`, `watch-main.test.ts`, `watch.process.int.test.ts`, acceptance feature |
| REQ-WATCH-06 | J → Z, K | `watch-state.test.ts`, `watch-state.pbt.test.ts`, `watch.flow.test.ts`, `watch.process.int.test.ts` (cancel, leave, double press, over a process group) |
| REQ-WATCH-07 | H | `terminal.test.ts`, `watch.flow.test.ts` (restore after every child), `watch.terminal.int.test.ts` (pseudo-terminal, Linux, forced stop) |
| REQ-WATCH-08 | D | `watch.process.int.test.ts` (changed help summary), acceptance feature |
| REQ-WATCH-09 | E | `fs-watcher.test.ts`, `fs-watcher.int.test.ts`, `watch.process.int.test.ts` (polling), acceptance feature |
| REQ-CMD-11 | A | `watch-plan.test.ts`, `run-process.test.ts`, `module-load.gate.test.ts` |
