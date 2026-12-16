# @modular-cli/cli

Shell de entrada (binário `modular-cli`): liga as peças e não tem regra de negócio. Contém a política embutida na release (ADR 0009), os manifestos dos módulos gerados no build, o programa Commander em PT-BR, a saída humana/JSON e a TUI do shell (seletor de grupos).

**Dependências permitidas:** todos os pacotes do projeto (verificado por `pnpm run boundaries`).

## Estrutura

- `src/bin.ts`: ponto de entrada; chama `runProcess()`. Nunca recebe uma política diferente da embutida.
- `src/bootstrap/`: `wire.ts` (composição), `create-cli.ts` (argv → código de saída), `run-process.ts` (sinais e saída), `embedded-policy.ts`, `builtin-manifests.ts`.
- `src/adapters/inbound/commander/`: flags globais, rótulos PT-BR e construção do programa.
- `src/adapters/outbound/write-output.ts`: única escrita do resultado em stdout/stderr.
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
