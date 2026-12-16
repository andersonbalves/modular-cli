# acceptance

Projeto Cucumber (Gherkin em PT-BR, tags `@REQ-<AREA>-NN`) que executa o binário construído da CLI como processo filho, com um diretório da CLI temporário e addons de fixture publicados no Verdaccio e instalados com o npm do sistema.

```sh
task registry:up                                                  # Verdaccio no ar
cd app/core && pnpm run build && pnpm --filter modular-cli-acceptance run test                     # serial
cd app/core && pnpm --filter modular-cli-acceptance run test --parallel 4
```

Há um segundo executor, nativo em Rust (`../acceptance-rs`, opcional e nunca distribuído), sobre as mesmas features. A partir de `app/core`, depois do `pnpm run build`:

```sh
task acceptance:rust -- --workers 4 --tags "@REQ-CMD-03"   # só o Rust
task acceptance:parity -- --workers 4                      # os dois, com o veredito de paridade
```

Os executores continuam independentes: o comando do Cucumber não precisa do Cargo ([ADR 0010](../../../docs/adr/0010-two-acceptance-executors.md)). Um passo novo precisa ser escrito nos dois, com a mesma expressão; a paridade acusa o que faltar.

- `features/`: ajuda e versão, saída JSON, códigos de saída, cancelamento, descoberta de addons, cache de manifestos, política e permissões, diretório da CLI, rede de segurança e instância única do `react`.
- `fixtures/addons/`: addons de fixture (válido, TUI, `apiVersion: 2`, que lança exceção, que declara variáveis acima do teto, que traz o próprio `react`).
- `support/modular-cli-test.mjs`: entrada só de teste, com a política de fixture.
