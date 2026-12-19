# @modular-cli/self-manager

Módulo embutido da `modular-cli` que gerencia a própria instalação: atualizar, reverter, consultar e desinstalar a CLI.

## Comandos

- `self update [--version <v> | --channel latest|dev]` — instala a versão alvo no diretório da CLI home, verifica-a e só então troca `versions/current`.
- `self rollback` — volta para a versão anterior instalada (`NOT_FOUND/NO_ROLLBACK_AVAILABLE` quando não há).
- `self status` — versão ativa, Node.js, versões instaladas, canal e se `bin/` está no `PATH`.
- `self uninstall [--yes] [--purge]` — remove o bloco de `PATH`, `bin/`, `runtime/` e `versions/`; sem `--purge` mantém `config.yaml`, `state/` e `addons/`.

## Fluxo e rastreabilidade

- Instalação e atualização: [`../../engine/src/application/self/flows/update/self-update.flow.mmd`](../../engine/src/application/self/flows/update/self-update.flow.mmd) e o [README do fluxo](../../engine/src/application/self/flows/update/README.md).
- Primeira execução: [`../../engine/src/application/self/flows/bootstrap/self-bootstrap.flow.mmd`](../../engine/src/application/self/flows/bootstrap/self-bootstrap.flow.mmd).
- Especificação: `openspec/changes/runtime-distribution/specs/self-update/spec.md` e `cli-installation/spec.md`.

| Requisito | Código | Evidência |
| :--- | :--- | :--- |
| `REQ-UPD-01..06` | `src/self-manager.handlers.ts` e `engine/.../flows/update/` | `self-update.flow.test.ts`, `update.int.test.ts` (Verdaccio), acceptance `atualizacao.feature` |
| `REQ-INSTL-05` | `engine/.../adapters/outbound/self/uninstall-cli.ts` | `uninstall-cli.test.ts`, acceptance `desinstalacao.feature` |
| `REQ-INSTL-01` | `cli/launcher-bootstrap.cjs`, `engine/.../flows/bootstrap/` | `cli/test/launcher.test.cjs`, acceptance `primeira-execucao.feature` |

Guia para a pessoa usuária: [instalação e manutenção](../../../../../app/docs/content/docs/documentacao/instalacao.mdx).
