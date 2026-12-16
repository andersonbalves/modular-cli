# acceptance

Projeto Cucumber (Gherkin em PT-BR, tags `@REQ-<AREA>-NN`) que executa o binário construído da CLI como processo filho, com um diretório da CLI temporário e addons de fixture publicados no Verdaccio e instalados com o npm do sistema.

```sh
task registry:up                                                  # Verdaccio no ar
cd app/core && pnpm run build && pnpm --filter modular-cli-acceptance run test                     # serial
cd app/core && pnpm --filter modular-cli-acceptance run test --parallel 4
```

- `features/`: ajuda e versão, saída JSON, códigos de saída, cancelamento, descoberta de addons, cache de manifestos, política e permissões, diretório da CLI, rede de segurança e instância única do `react`.
- `fixtures/addons/`: addons de fixture (válido, TUI, `apiVersion: 2`, que lança exceção, que declara variáveis acima do teto, que traz o próprio `react`).
- `support/modular-cli-test.mjs`: entrada só de teste, com a política de fixture.
