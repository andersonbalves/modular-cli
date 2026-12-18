# @modular-cli/cli

Shell de entrada (binário `modular-cli`): liga as peças e não tem regra de negócio. Contém a política embutida na release (ADR 0009), os manifestos dos módulos gerados no build, o programa Commander em PT-BR, a saída humana/JSON e a TUI do shell (seletor de grupos).

**Dependências permitidas:** todos os pacotes do projeto (verificado por `pnpm run boundaries`).

## Estrutura

- `src/bin.ts`: ponto de entrada; chama `runProcess()`. Nunca recebe uma política diferente da embutida.
- `src/bootstrap/`: `wire.ts` (composição), `create-cli.ts` (argv → código de saída), `run-process.ts` (sinais e saída), `embedded-policy.ts`, `builtin-manifests.ts`.
- `src/adapters/inbound/commander/`: flags globais, rótulos PT-BR e construção do programa.
- `src/adapters/outbound/write-output.ts`: única escrita do resultado em stdout/stderr.
- `src/adapters/outbound/ui/`: coordenador de stderr e adaptador de `ui` (spinner e progresso); ver [Apresentação da saída](#apresentação-da-saída).
- `src/domain/render-human.ts`, `ansi-paint.ts`, `presentation-of.ts`, `ui-mode.ts`: renderização humana dos blocos e decisão do modo de `ui` (puros).
- `src/tui/`: seletor de grupos e montagem das views; só é carregado por `import()` dinâmico (regra `layer-tui-lazy`).

## Comandos

A partir de `app/core`:

```sh
pnpm --filter @modular-cli/cli run build   # tsc + dist/bootstrap/builtin-manifests.json
```

A partir da raiz do repositório:

```sh
task cli -- --help                          # compila e roda com MODULAR_CLI_HOME=.user/.modular-cli
task cli -- <addon> <comando> --json
```

O launcher de instalação requer Node.js 18 ou superior na primeira execução; a CLI usa o runtime incluído após a inicialização.

## Apresentação da saída

O Host é dono da aparência (ADR 0016): o addon devolve `data` e `blocks`, e `ui` para esperas. O resultado é validado no engine, renderizado por `renderBlocks` (`@modular-cli/ui-core`) com o `Paint` ANSI do tema, e escrito em stdout; o andamento vai só para stderr.

- Diagrama da saída: [present-output.flow.mmd](./src/domain/present-output.flow.mmd)
- Diagrama do andamento: [progress-handle.flow.mmd](./src/adapters/outbound/ui/progress-handle.flow.mmd)

| Requisito | Código | Evidência |
| :--- | :--- | :--- |
| `REQ-PRES-02`, `REQ-CMD-06` | `src/domain/render-human.ts`, `src/adapters/outbound/write-output.ts` | [render-human.test.ts](./src/domain/render-human.test.ts), [write-output.test.ts](./src/adapters/outbound/write-output.test.ts), [bin.int.test.ts](./test/bin.int.test.ts) |
| `REQ-PRES-03` | `engine`: `normalize-outcome.ts` | [bin.int.test.ts](./test/bin.int.test.ts), [apresentacao-de-saida.feature](../../acceptance/features/apresentacao-de-saida.feature) |
| `REQ-PRES-04`, `REQ-VIS-04` | `src/domain/ansi-paint.ts`, `src/domain/presentation-of.ts` | [ansi-paint.test.ts](./src/domain/ansi-paint.test.ts), [presentation-of.test.ts](./src/domain/presentation-of.test.ts), [cli-domain.pbt.test.ts](./src/domain/cli-domain.pbt.test.ts) |
| `REQ-PRES-05` | `ui-core`: `sanitize`; `render-human.ts` | [render-human.test.ts](./src/domain/render-human.test.ts), [apresentacao-de-saida.feature](../../acceptance/features/apresentacao-de-saida.feature) |
| `REQ-VIS-03` | `src/domain/render-human.ts`, `tui-components` | [visual-parity.int.test.ts](./test/visual-parity.int.test.ts) |
| `REQ-PRES-06`, `REQ-PRES-10` | `src/adapters/outbound/ui/ui-adapter.ts`, `stderr-coordinator.ts`, `src/bootstrap/wire.ts` | [ui-adapter.int.test.ts](./src/adapters/outbound/ui/ui-adapter.int.test.ts), [stderr-coordinator.test.ts](./src/adapters/outbound/ui/stderr-coordinator.test.ts) |
| `REQ-PRES-07`, `REQ-PRES-08`, `REQ-PRES-09` | `src/domain/ui-mode.ts`, `ui-adapter.ts` | [ui-mode.test.ts](./src/domain/ui-mode.test.ts), [ui-adapter.int.test.ts](./src/adapters/outbound/ui/ui-adapter.int.test.ts), [bin.int.test.ts](./test/bin.int.test.ts) |
| `REQ-CMD-05`, `REQ-CMD-03` | `src/adapters/inbound/commander/build-program.ts`; `engine`: `run-command.flow.ts` | [build-program.test.ts](./src/adapters/inbound/commander/build-program.test.ts), [bin.int.test.ts](./test/bin.int.test.ts) |
| `REQ-CMD-10` | `src/bootstrap/wire.ts` (provedor adiado de `ui`) | [module-load.gate.test.ts](./test/module-load.gate.test.ts) |
