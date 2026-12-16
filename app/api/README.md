# api

Contratos públicos e estáveis para autores de addons: `@modular-cli/sdk` e `@modular-cli/tui-components`. É o único projeto do qual addons podem depender.

Publica prereleases `-dev` no registry local com `task api:publish:dev` (ou `task dev:sync-api` na raiz, que também atualiza `core` e `addons-examples`).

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

## Matriz de compatibilidade publicada (REQ-TKIT-09)

`pnpm run contract-smoke` (ou `task contract-smoke`) instala, fora do workspace, só artefatos publicados no registry local: o consumidor mínimo do SDK e, para cada par da matriz, o host (`@modular-cli/cli`) em um prefixo descartável e o addon em um `MODULAR_CLI_HOME` descartável, executando um comando do addon.

Os artefatos exatos (nome, versão e `integrity` sha512) e as combinações ficam em [test/contract-smoke/matrix.json](test/contract-smoke/matrix.json):

| Direção | Significado |
| :--- | :--- |
| `current-host/previous-addon` | host atual com um addon publicado antes dele |
| `previous-host/current-addon` | o inverso: host anterior com o addon atual |

**Não suportado:** addons cujo peer é `^0.1.0` (os `addon-skills` publicados em 2026-12-12) não instalam em nenhum host `-dev`: em semver o SDK prerelease do host não satisfaz essa faixa (`NO_COMPATIBLE_VERSION`). Para o canal `dev`, declare `>=0.1.0-0 <0.2.0`.

**Falhas:** o script imprime um relatório JSON e sai diferente de zero quando um par falha (`failed`) ou quando a evidência está incompleta (`incomplete`): registry fora do ar (`unreachable`), versão fixada inexistente (`missing`) ou republicada com outro conteúdo (`mismatched`). Nunca substitui um artefato por link do workspace. `task registry:reset` apaga o que foi publicado: depois dele, publique de novo (`task api:publish:dev`, `task release:dev`, `task examples:publish-dev`) e atualize as versões e `integrity` em `matrix.json` (`npm view <pacote>@<versão> dist.integrity`).

## Hooks

`.pre-commit-config.yaml` (prek): formatação, lint e typecheck no commit; testes com cobertura, fronteiras e referências entre projetos no push. Cada hook chama o mesmo script `pnpm run` que você roda à mão.

## Documentação

`docs/adr/` (quando existir) registra as decisões de fronteira de pacotes deste projeto. Vocabulário e decisões transversais: `GLOSSARY.md` e `docs/adr/` na raiz.
