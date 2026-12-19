# modular-cli

CLI modular e extensível por addons, escrita em TypeScript sobre Node.js 26. A CLI monta a árvore de comandos a partir de manifestos (sem importar os addons), executa cada comando em modo _headless_ ou em TUI (Ink) e aplica uma política de confiança e permissões embutida na release.

- Arquitetura: [`app/docs/content/docs/arquitetura/`](app/docs/content/docs/arquitetura/) e [`docs/CLI_STRUCTURE.mmd`](docs/CLI_STRUCTURE.mmd)
- Como contribuir: [`CONTRIBUTING.md`](CONTRIBUTING.md)
- Decisões: [`docs/adr/`](docs/adr/README.md)
- Vocabulário: [`GLOSSARY.md`](GLOSSARY.md)

## Projetos

| Pasta | Conteúdo |
| :--- | :--- |
| `app/api` | `@modular-cli/sdk` e `@modular-cli/tui-components`: o contrato público dos addons (publicados no registro local). |
| `app/core` | A CLI: `cli` (binário), `engine` (implementação), `module-api` (contrato dos módulos), `modules/*` e `acceptance/` (Cucumber em PT-BR). |
| `app/addons-examples` | Addons de exemplo. |
| `app/docs` | Site de documentação estático em PT-BR (privado): guias, referência gerada, diagramas e exemplos de terminal capturados da CLI real ([ADR 0018](docs/adr/0018-static-documentation-site.md), [ADR 0019](docs/adr/0019-reproducible-terminal-capture.md)). |
| `server` | Verdaccio (registro npm local) e serviços de apoio. |

## Primeiros passos

```sh
task setup                  # confere ferramentas, sobe o Verdaccio e instala os projetos
task cli -- --version       # compila e roda a CLI com o diretório de desenvolvimento (.user/.modular-cli)
task cli -- --help
task cli -- --json <addon> <comando>
```

`task cli` define `MODULAR_CLI_HOME` como `.user/.modular-cli`, então nada é criado em `~/.modular-cli`. Variáveis úteis:

| Variável | Efeito |
| :--- | :--- |
| `MODULAR_CLI_HOME` | Diretório da CLI (padrão `~/.modular-cli`). |
| `MODULAR_CLI_DEV_ADDONS` | Diretórios de addons em desenvolvimento, separados por vírgula (importados a cada execução; tratados como `community`). |
| `MODULAR_CLI_WATCH_INTERVAL` | Milissegundos entre varreduras do `--watch`, para sistemas de arquivos que não emitem eventos (por exemplo, discos montados no WSL). |
| `MODULAR_CLI_REBUILD_CACHE=1` | Reconstrói o cache de manifestos. |
| `CI` | Qualquer valor diferente de vazio, `false` ou `0` desliga a TUI. |

A vitrine de componentes (`app/addons-examples/packages/showcase`) roda direto do repositório, sem instalar nada:

```sh
(cd app/addons-examples && pnpm run build)
MODULAR_CLI_DEV_ADDONS=app/addons-examples/packages/showcase task cli -- showcase catalog
MODULAR_CLI_DEV_ADDONS=app/addons-examples/packages/showcase task cli -- showcase gallery   # galeria interativa
```

Para reexecutar o comando a cada alteração, use `--watch` como primeiro argumento (não funciona em CI):

```sh
MODULAR_CLI_DEV_ADDONS=app/addons-examples/packages/showcase task cli -- --watch showcase catalog
```

Para trabalhar na própria CLI, `task dev:watch -- showcase gallery` recompila `app/core` e `app/addons-examples` e reinicia o comando a cada mudança. Para que edições em `app/api` apareçam, rode `task dev:link` antes e `task dev:unlink` depois: o link existe só na árvore de trabalho e nunca é commitado (hooks de commit e push e a CI o recusam); `task dev:link:status` mostra o estado.

Com o Verdaccio no ar, `task examples:publish:dev` publica os exemplos e `task cli -- addon install @modular-cli/addon-showcase` os instala (a política de desenvolvimento os lista).

Flags globais, aceitas antes ou depois do comando: `--json`, `--no-tui`, `--simulate-tui`, `--theme <nome>`, `--verbose`, `--debug-telemetry`.

## Documentação

```sh
task docs:dev               # captura os exemplos e sobe o servidor de desenvolvimento
task docs:build             # captura de novo e publica uma exportação completa em app/docs/out
task docs:preview           # serve a última exportação completa (DOCS_PORT, padrão 3000)
task docs:verify            # valida os cenários de terminal em HEAD (ou -- --revision <commit>)
```

`DOCS_BASE_PATH=/prefixo task docs:build` gera o site para um subcaminho. As gravações (`.ansi`, `.cast`) são sempre regeneradas e nunca versionadas; só os cenários em `app/docs/scenarios/` vão para o Git. O hook de pre-push verifica cada commit enviado e exige o Verdaccio no ar.

## Verificações

```sh
task check                                            # formatação, lint, tipos, fronteiras, testes e cobertura (api, core, examples e docs)
cd app/core && pnpm --filter modular-cli-acceptance run test   # aceitação (exige o Verdaccio no ar)
```

Mensagens de commit: `tipo(escopo): assunto`, com escopo em `api, core, examples, server, openspec, docs, skills`.
