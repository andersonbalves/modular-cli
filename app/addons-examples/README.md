# addons-examples

Addons de exemplo (`@modular-cli/addon-skills`, `@modular-cli/addon-devin`, `@modular-cli/addon-hello`, `@modular-cli/addon-showcase`) que dependem apenas do SDK público.

Consome o SDK somente pelo registry local (veja `task dev:sync-api`).

`@modular-cli/addon-showcase` é a vitrine de componentes, blocos e `ui`: veja [`packages/showcase/README.md`](packages/showcase/README.md).

## Comandos

Dentro deste diretório (o projeto funciona sozinho, como se fosse um repositório próprio):

```sh
pnpm install            # dependências (registry local precisa estar de pé: `task registry:up` na raiz)
pnpm run build          # compila todos os pacotes
pnpm run check          # todos os gates: format, lint, typecheck, boundaries, check-project-refs, testes com cobertura
pnpm run test           # testes unitários e de propriedade
pnpm run format         # reescreve o formato (oxfmt)
pnpm run boundaries     # fronteiras de camadas e de pacotes
```

Os mesmos comandos existem como tasks: `task install`, `task build`, `task test`, `task check`. Na raiz do repositório, `task check` executa os três projetos em ordem (api, core, examples).

## Hooks

`.pre-commit-config.yaml` (prek): formatação, lint e typecheck no commit; testes com cobertura, fronteiras e referências entre projetos no push. Cada hook chama o mesmo script `pnpm run` que você roda à mão.

## Documentação

`docs/adr/` (quando existir) registra as decisões de fronteira de pacotes deste projeto. Vocabulário e decisões transversais: `GLOSSARY.md` e `docs/adr/` na raiz.
