# Verificação — runtime-distribution

Registro dos comandos executados e dos resultados (tarefa 8.1). Ambiente: Linux x64 (WSL2).

Serviços locais via `task registry:up` (`server/compose.yaml`), em portas `58xxx` para não colidir com
outros projetos que usam `8xxx` no mesmo host:

- Verdaccio: `http://localhost:48873`
- OAuth mock (`auth`): `http://localhost:48085`
- `devin`: `http://localhost:48086`

Dev publicado com `task release:dev` (`0.1.0-dev.20261216T030238775Z`, tag `dev`).

## Resultados

| Comando | Resultado |
| :--- | :--- |
| `task check` (raiz: `api:check`, `core:check`, `examples:check`) | passa: api 322 testes, core 716 testes (9 pulados), examples 83 testes |
| `pnpm run check` em `app/core` (`format:check`, `lint`, `typecheck`, `boundaries`, `check-project-refs`, `test:coverage`) | passa: 102 arquivos de teste, 716 testes; linhas 90,73% (limite 90%) |
| `node --test test/` em `app/core/packages/runtime` | 5 de 5 passam (checagem estrutural de SHASUMS256/GPG, pacotes por plataforma, versão fixa, deriva de Node) |
| `MODULAR_CLI_REGISTRY_TEST=1 npx vitest run --project @modular-cli/engine packages/engine/src/application/self/flows/update` | 13 de 13 passam (atualização contra o Verdaccio, incluindo processo morto durante o download) |
| `cucumber-js` (acceptance completa, `app/core/acceptance`) | 95 de 95 cenários passam; 703 de 703 steps |

## Observações

- Os 8 cenários de autenticação que falhavam antes (`IDENTITY_PROVIDER_UNAVAILABLE`) não eram defeito
  do código: as portas `8085` e `8086` estavam ocupadas por outro projeto. Com as portas `58xxx`, passam.
- A faixa pedida (`88xxx`) não é válida: porta TCP vai até 65535, e o Docker recusou `88086`
  (`invalid hostPort`). Usou-se `58xxx`, o mais próximo da intenção (5 dígitos, fora da faixa `8xxx`).
- Os testes do bootstrap (`packages/cli/src/bootstrap/wire.test.ts` e `run-process.test.ts`) cobrem o
  caminho que antes só a acceptance exercitava. A cobertura de linhas voltou para acima de 90%.

## Pendências

- Remoção do `PATH` do usuário no Windows (`self uninstall`, tarefa 4.5): implementada e coberta por testes unitários com a remoção injetada; não executada em Windows real.
- Validação ponta a ponta em `linux-arm64`, `darwin-arm64`, `darwin-x64` e `win32-x64` (ver ROADMAP).
  Esta verificação cobre somente `linux-x64`.
