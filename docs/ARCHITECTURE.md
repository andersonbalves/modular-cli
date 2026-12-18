# Arquitetura da CLI Modular

Visão consolidada do `modular-cli` depois da change `engine-host`: quais pacotes existem, como a CLI inicia e executa um comando, onde ficam os arquivos e quais regras de confiança valem. As decisões estão nos ADRs em [`docs/adr/`](./adr/README.md); o vocabulário, em [`GLOSSARY.md`](../GLOSSARY.md). O grafo de pacotes está em [`CLI_STRUCTURE.mmd`](./CLI_STRUCTURE.mmd).

---

## 1. Princípios

1. **Lazy loading em dois estágios (ADR 0002).** O boot lê só dados: o cache de manifestos e os manifestos embutidos. Código de addon, `react` e `ink` só entram na memória quando o comando escolhido precisa deles. Um teste (o _module-load gate_) mede isso com 20 addons instalados.
2. **Erros como valores (ADR 0001).** Tudo que atravessa uma fronteira é `Result`/`ResultAsync` com `CliError`. O host tem uma rede de segurança: exceção, rejeição ou `err("boom")` de um addon vira `INTERNAL/UNEXPECTED_FAILURE`, sem vazar mensagem nem pilha.
3. **Núcleo funcional, casca imperativa (Flow-First FCIS).** `domain/` é puro (sem `process`, relógio, disco, `react`), `application/` descreve os fluxos, `adapters/` fazem I/O, `bootstrap/` liga tudo. Um verificador de fronteiras (`task check`) barra importações proibidas.
4. **A política pertence à release (ADR 0009).** Confiança e permissões são calculadas a cada execução a partir de uma política embutida; nenhum arquivo do usuário a altera.
5. **Cada arquivo tem um dono (ADR 0004).** `config.yaml` é do usuário; `state/` e `addons/` são da CLI; a CLI nunca grava no `config.yaml`.

## 2. Pacotes

| Pacote | Onde | Papel |
| :--- | :--- | :--- |
| `@modular-cli/sdk` | `app/api` (publicado) | Contrato público dos addons: manifesto `apiVersion: 1`, portas, `CliError`, envelope `--json`, códigos de saída, `Result`. |
| `@modular-cli/tui-components` | `app/api` (publicado) | Design system do terminal: Ink, temas, teclas reservadas, `mountTui`, `ProgressBar`, `TaskList`. |
| `@modular-cli/ui-core` | `app/api` (publicado) | Núcleo visual puro, sem React nem Ink: tokens e paletas, símbolos de status, `sanitize`, cálculo de tabela, árvore e progresso, e `renderBlocks`. Usado por `tui-components`, pelo `cli` e pela entrada de testes do SDK; addons e `engine` nunca o declaram (ADR 0016). |
| `@modular-cli/module-api` | `app/core/packages/module-api` | Contrato privilegiado dos módulos: contexto do addon + portas de leitura administrativa (política, addons, configurações). |
| `@modular-cli/engine` | `app/core/packages/engine` | Implementação: boot, política, descoberta, execução, _recorder_ de telemetria, CLI home. Nunca importado por addon ou módulo. |
| `@modular-cli/cli` | `app/core/packages/cli` | Binário `modular-cli`: política embutida, manifestos dos módulos, Commander em PT-BR, saída humana/JSON, TUI do shell (seletor de grupos). Só liga as peças. |
| `addon-manager`, `config-manager` | `app/core/packages/modules` | Módulos embutidos. Nesta change só têm manifesto e leituras; as escritas chegam com `addon-lifecycle`. |
| `acceptance` | `app/core/acceptance` | Cucumber em PT-BR que executa o binário construído, com addons de fixture publicados no Verdaccio. |

Dentro de `engine` e `cli`, as camadas seguem o padrão `domain/`, `application/` (um diretório por fluxo, com `<nome>.flow.mmd` e `README.md`), `adapters/{inbound,outbound}/`, `bootstrap/`, e, só no `cli`, `tui/`.

### Arestas permitidas e composição adiada (ADR 0011)

| De | Pode importar | Verificação |
| :--- | :--- | :--- |
| `domain/` | só `domain/` e bibliotecas puras | `layer-domain-isolated` |
| `application/` | `domain/`, outros fluxos, portas (`ports.ts`) e **tipos** de `adapters/outbound/` | `layer-application-no-shell`; no código migrado, `composition-lazy-adapters` |
| `adapters/inbound/`, `tui/` | `application/`, `domain/` | `layer-ui-no-outbound-or-bootstrap` |
| `bootstrap/` (engine e cli) | tudo; `tui/` só por `import()` dinâmico | `layer-tui-lazy` |

No código migrado (os fluxos `engine/src/application/addons/flows/{install,prepare,commit}/`, `diagnostics/`, a orquestração de escrita em `addons/addon-admin.ts`, `prepared-handles.ts`, `abort-prepared.ts`, `unexpected-failure.ts` e `admin-reads/`), a aplicação não escolhe adapter concreto: nem por `import` estático, nem por `import()` dinâmico, nem por re-export, direto ou através de uma cadeia de re-exports. Ela recebe capacidades já construídas. `engine/src/bootstrap/deferred-providers.ts` cria provedores adiados de npm, inspetor de manifestos, scaffold, sessão e instalação; `cli/src/bootstrap/wire.ts` os entrega a `createEngine`. Cada provedor carrega o adapter só no primeiro uso, então `--help` e `--version` com cache aquecido não carregam nenhum (o _module-load gate_ confere). A verificação `composition-lazy-adapters` de `pnpm run boundaries` informa a cadeia completa e a regra.

Os adapters de saída ficam agrupados por capacidade: `adapters/outbound/filesystem/`, `registry/`, `inspection/`, `auth/`, `telemetry/` e `self/`; apenas `config-port.ts` e `shared-instance-hooks.ts` continuam na raiz de `adapters/outbound/`.

Diretórios de fluxo migrados (lista `migratedFlows` em `app/core/boundaries.config.ts`) seguem `application/<domínio>/flows/<fluxo>/` com um único `<nome>.flow.ts`, um `<nome>.flow.mmd` de mesmo nome e um `README.md` cuja tabela de rastreabilidade liga os testes. A verificação `flow-navigation` aponta diagrama ausente ou link quebrado e não lê os fluxos que não estão na lista. A regra `flow-naming` (REQ-GATE-17) rejeita nomes genéricos (`flow.ts`, `flow.mmd`, `flows.ts`, `handlers.ts`) ou duplicados no mesmo projeto.

## 3. Estágio 1: boot (sem importar addons)

```mermaid
flowchart TD
  A["bin.ts: sinais, última defesa"] --> B["wire: CLI home, hooks de instância única, adapters"]
  B --> C["boot: política, config.yaml, state/, addon home"]
  C --> D["reconciliar lockfile e state/addons.json"]
  D --> E["plano do cache: reaproveitar, reconstruir só o que mudou"]
  E --> F["árvore de comandos + avisos"]
  F --> G["Commander: --help, --version, resolução do comando"]
```

- A política é validada a cada boot (`INTERNAL/INVALID_POLICY` se inválida). O `config.yaml` é decodificado com avisos por chave; a CLI nunca falha por causa dele.
- A confiança (`builtin`, `official`, `community`) é calculada, nunca armazenada: pacote no catálogo, instalado de registry cujo host consta em `trustedRegistries`; tarball ou registry desconhecido sempre resulta em `community`.
- Permissões efetivas = declaradas ∩ teto; para `community`, ainda ∩ concessão do usuário, e `auth` nunca é concedida.
- O cache (`addons/manifest-cache.json`) guarda só dados e é chaveado por versão, _integrity_, URL resolvida e versão da CLI. Só a entrada que mudou é reimportada; cache ausente ou corrompido é reconstruído com um aviso. Um addon inválido (por exemplo `apiVersion: 2`) é ignorado com aviso e não derruba os outros.
- Diretórios em `MODULAR_CLI_DEV_ADDONS` são importados a cada execução (sem cache) e tratados como `community` sem concessões.

## 4. Estágio 2: execução do comando

```mermaid
flowchart TD
  P["Commander seleciona o comando"] --> M["modo: headless ou TUI (TTY, CI, --json, --no-tui, resolveMode)"]
  M --> I["import() do manifesto da fonte escolhida"]
  I -->|"caminho sumiu ou import falha"| X["ADDON_LOAD_FAILED + invalida a entrada do cache"]
  I --> S["decodifica a seção do addon no config.yaml (schema do addon)"]
  S -->|"inválida"| V["VALIDATION/INVALID_ADDON_SETTINGS (exit 2)"]
  S --> C["contexto: ConfigPort, LoggerPort, TelemetryPort, AuthPort, sinal de abort (+ ui no headless)"]
  C --> H["loadHeadless().execute() ou mountTui(view)"]
  H --> N["normaliza: Result, throw, rejeição, forma inválida"]
  N --> B["valida os blocos (INTERNAL/INVALID_ADDON_OUTPUT)"]
  B --> O["saída: blocos renderizados, envelope JSON ou código da view"]
```

- **Saída.** O handler devolve `{ data, blocks? }`. Sem `--json`: sucesso em stdout com os blocos (`status`, `text`, `table`, `tree`, `keyValue`, `section`, `list`, `code`) desenhados pelo host com o tema, `NO_COLOR`, a largura do terminal e o texto sanitizado; sem blocos, `data` indentado. Falha em stderr como `✖ [CATEGORIA] mensagem` + dica. Bloco fora do vocabulário vira `INTERNAL/INVALID_ADDON_OUTPUT` (exit 1) antes de qualquer escrita. Com `--json`: exatamente um envelope em stdout; avisos sempre em stderr; erro de uso é envelope `VALIDATION` com `source: host`.
- **Progresso.** O handler headless recebe `HeadlessContext`, que acrescenta `ui` (`spinner`, `progress`) ao `AddonContext`. O adapter, em `cli/src/adapters/outbound/ui`, é carregado só no primeiro uso, escreve apenas em stderr (animado no terminal, um marco por linha com `--verbose` fora dele, silencioso nos demais casos) e divide um coordenador de stderr com o logger para as linhas não se misturarem. Views não recebem `ui`.
- **Comando só com view.** Sem `loadHeadless`, o comando abre a TUI no terminal; com `--json`, `--no-tui`, em CI ou sem TTY falha com `VALIDATION/TUI_REQUIRED` (exit 2). A ajuda o marca como `[interativo]`.
- **Códigos de saída.** 0 em sucesso; o código da categoria na falha (`NOT_FOUND` 4 etc.); 2 em erro de uso; o código devolvido pela view no modo TUI; 130 no cancelamento.
- **Cancelamento.** O primeiro `SIGINT` aborta o comando (`context.signal`) e a CLI espera ele terminar; um comando cancelado nunca imprime sucesso (`CANCELLED/OPERATION_CANCELLED`). O segundo `SIGINT` sai na hora com 130. _Lacuna conhecida:_ `AddonContext` do SDK ainda não declara `signal`; o host o anexa em tempo de execução e a tipagem pública chega numa change futura do SDK.
- **Auditoria.** Leitura de variável de ambiente negada, uso negado de `auth`, permissão declarada acima do teto e violações do contrato do addon geram eventos `security.*`/`addon.*` no _recorder_ em memória (o envio chega com `observability`).

## 5. Instância única dos pacotes compartilhados

`@modular-cli/sdk`, `@modular-cli/tui-components`, `react` e `ink` precisam existir uma só vez na execução; senão hooks quebram (`Invalid hook call`) e `instanceof` falha. O host registra _hooks_ síncronos de resolução (`module.registerHooks`) que redirecionam essas importações, feitas a partir do addon home ou de diretórios de desenvolvimento, para as cópias do host. Um addon que traga o próprio `react` renderiza normalmente, com o tema do host.

## 6. CLI home

```text
~/.modular-cli/                 (ou MODULAR_CLI_HOME)
  config.yaml                   do usuário: seção `cli` + uma seção por addon
  state/addons.json             da CLI: enabled, origin, source, installedAt, grants
  state/secrets.json            da CLI: segredos de addons, modo 0600 (aviso se mais aberto)
  addons/current                ponteiro para a geração ativa
  addons/generations/<n>/       projeto npm (package.json + lockfile = o que está instalado)
  addons/manifest-cache.json    derivado, reconstruível
  auth/  locks/  outbox/        reservados para changes seguintes
```

Escritas são atômicas (arquivo temporário no mesmo diretório + `rename`; temporários órfãos são removidos depois) e leituras nunca travam. Se o diretório não pode ser usado, o comando falha com `INTERNAL/CLI_HOME_UNAVAILABLE` citando o caminho.

## 7. Módulos

Um módulo só recebe o contexto privilegiado (`policy`, `addons`, `settings`) se o pacote constar na lista de módulos da política **e** for carregado da release; um pacote com o mesmo nome no addon home é um addon da comunidade. Nesta change as portas são de leitura (visão da política, lista de addons com tier e permissões, configurações com segredos mascarados); as operações de escrita declaradas respondem `INTERNAL/NOT_IMPLEMENTED` até `addon-lifecycle`.

## 8. Como rodar e testar

```sh
task setup                   # ferramentas, Verdaccio, instalação dos projetos
task cli -- --help           # roda a CLI com o home de desenvolvimento (.user/.modular-cli)
task check                   # formatação, lint, tipos, fronteiras, testes e cobertura
cd app/core && pnpm --filter modular-cli-acceptance run test   # aceitação (Verdaccio no ar)
```

## 9. O que vem depois

O [roadmap](./ROADMAP.md) organiza as próximas entregas e aponta para as changes arquivadas. Consulte também o [guia de distribuição de addons](./ADDON_DISTRIBUTION.md).
