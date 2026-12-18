# modular-cli

CLI modular e extensível por addons, escrita em TypeScript sobre Node.js 26. A CLI monta a árvore de comandos a partir de manifestos (sem importar os addons), executa cada comando em modo _headless_ ou em TUI (Ink) e aplica uma política de confiança e permissões embutida na release.

- Arquitetura: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) e [`docs/CLI_STRUCTURE.mmd`](docs/CLI_STRUCTURE.mmd)
- Decisões: [`docs/adr/`](docs/adr/README.md)
- Vocabulário: [`GLOSSARY.md`](GLOSSARY.md)
- Ordem das changes: [`docs/ROADMAP.md`](docs/ROADMAP.md)

## Projetos

| Pasta | Conteúdo |
| :--- | :--- |
| `app/api` | `@modular-cli/sdk` e `@modular-cli/tui-components`: o contrato público dos addons (publicados no registro local). |
| `app/core` | A CLI: `cli` (binário), `engine` (implementação), `module-api` (contrato dos módulos), `modules/*` e `acceptance/` (Cucumber em PT-BR). |
| `app/addons-examples` | Addons de exemplo. |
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

## Verificações

```sh
task check                                            # formatação, lint, tipos, fronteiras, testes e cobertura
cd app/core && pnpm --filter modular-cli-acceptance run test   # aceitação (exige o Verdaccio no ar)
```

Mensagens de commit: `tipo(escopo): assunto`, com escopo em `api, core, examples, server, openspec, docs, skills`.
