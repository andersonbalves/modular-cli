# Verificação — runtime-distribution

Registro dos comandos executados e dos resultados (tarefa 8.1). Ambiente: Linux x64, Verdaccio em
`http://localhost:4873` (`task registry:up`), dev publicado com `task release:dev`
(`0.1.0-dev.20261216T024431517Z`, tag `dev`).

## Resultados

| Comando | Resultado |
| :--- | :--- |
| `node --test test/` em `app/core/packages/runtime` | 5 de 5 passam (SHASUMS256/GPG, pacotes por plataforma, versão fixa, deriva de Node) |
| `MODULAR_CLI_REGISTRY_TEST=1 npx vitest run packages/engine/src/application/self/flows/update` | 13 de 13 passam (fluxo de update e cenários contra o Verdaccio, incluindo processo morto durante o download) |
| `pnpm run format:check`, `pnpm run lint`, `pnpm run typecheck`, `pnpm run boundaries`, `pnpm run check-project-refs` | passam |
| `pnpm run test:coverage` (em `app/core`) | **falha**: 705 testes passam, mas as linhas globais ficam em 89,55% (limite 90%). As linhas sem teste unitário estão em `packages/cli/src/bootstrap/run-process.ts` e `wire.ts`, cobertos só pela acceptance |
| `cucumber-js` (acceptance completa, `app/core/acceptance`) | 95 cenários: 87 passam e 8 falham. As falhas são todas de autenticação (`IDENTITY_PROVIDER_UNAVAILABLE`): o OAuth mock (porta 8085) e o `devin` (porta 8086) não sobem porque essas portas são usadas por outro projeto no mesmo host |
| Features de instalação, atualização e desinstalação (`@REQ-INSTL-01/02/04/05`, `@REQ-UPD-01/03/06`) | 10 de 10 passam |

## Pendências

- Cobertura global abaixo de 90% pelo bootstrap do `cli` (decidir: testes unitários do bootstrap ou política de exclusão).
- Cenários de autenticação dependem de liberar as portas 8085 e 8086 ou de remapear o OAuth mock e o `devin`.
- Remoção do `PATH` do usuário no Windows (`self uninstall`) ainda não implementada.
- Validação ponta a ponta em `linux-arm64`, `darwin-arm64`, `darwin-x64` e `win32-x64` (ver ROADMAP).
