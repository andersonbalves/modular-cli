# Roadmap

Ordem de trabalho do modular-cli. Primeiro **escrevemos todas as changes** (proposal, specs, design, tasks) e depois **aplicamos na ordem** abaixo.

Status: `planejada` → `escrita` → `em implementação` → `arquivada`

## Setup (fora de change)

- [x] `openspec/config.yaml` ajustado para este repositório
- [x] ADRs transversais em `docs/adr/` (0001–0009)
- [x] ADRs de fronteira de pacotes por projeto: `app/api/docs/adr/0001`, `app/core/docs/adr/0001`
- [x] `GLOSSARY.md`
- [x] `ROADMAP.md`

## Changes

| # | Change | Projetos | Depende de | Status |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `workspace-foundation` — 3 projetos pnpm com os nomes novos, Verdaccio no `server/compose.yaml` com publish `-dev` (`task dev:sync-api`), gates (tsc 7, oxlint/oxfmt, Vitest 95/90, fronteiras), hooks `prek`, automação `task`, `MODULAR_CLI_HOME` | api, core, addons-examples, server | — | arquivada |
| 2 | `sdk-foundation` — `@modular-cli/sdk` e `@modular-cli/tui-components`: manifesto `apiVersion: 1`, `CliError` como dado, exit codes, envelope `--json` v1, portas (com `span` e contrato do `AuthPort`), `sdk/testing`, design system TUI | api | 1 | arquivada |
| 3 | `engine-host` — `engine`, `module-api` e `cli`: boot lazy com cache de manifestos, CLI home separado por dono (`config.yaml` × `state/`), política embutida (`PolicySourcePort`), Commander/TUI, envelope e exit codes, safety net, portas reais (`AuthPort` → `AUTH/NO_SESSION`), Gherkin inicial | core | 2 | arquivada |
| 4 | `addon-lifecycle` — `addon-manager` e `config-manager`: install/update/uninstall/rollback em gerações com ponteiro, inspeção em processo filho, `--ignore-scripts` com allowlist na política, consentimento, locks, `config set` preservando comentários, `init addon`, exemplos `addon-skills` e `addon-devin` | core, addons-examples | 3 | arquivada |
| 5 | `auth-broker` — versão **provisória**: seção `identity` na política, PKCE com loopback, só o adapter headless (`open` imprime a URL), token em arquivo 0600, refresh único, `fetch` só para `audiences`, módulo `auth-manager` (`login`/`logout`/`auth status`), mock OAuth2 no compose (ADR 0008) | core, addons-examples, server | 4 | implementada; verificação pendente |
| 6 | `runtime-distribution` — pacotes `runtime-<os>-<cpu>` para 5 plataformas (SHASUMS256 + GPG), launcher com bootstrap na primeira execução, shims POSIX/`.cmd`, PATH com consentimento, `self update`/`rollback`/`status`/`uninstall`, npm embutido nos installs, publicação dos pacotes internos | core, server | 4 | implementada; gates e acceptance Linux verdes; remoção do PATH no Windows sem verificação em Windows real |
| 7 | `observability` — outbox JSONL sanitizado e limitado, worker destacado OTLP/HTTP, spans de `fetch` via `diagnostics_channel`, `traceparent` só para `propagationTargets`, seção `telemetry` na política (endpoint, amostragem, `auditAlwaysOn`), opt-out do usuário sem desligar auditoria, 2 collectors no compose | core, server | 3, 5 | implementada; gates e acceptance verdes (verificada) |
| 8 | `addon-authoring-skills` — skill `modular-cli-addon` (só neste repositório) e ajustes na `flow-first-fcis-typescript` (TS 7, oxc, checker de fronteiras, perfil workspace multi-pacote); sem specs (`skip_specs`) | skills | 1–7 | implementada (verificada com um agente novo) |

A 4 depende da 3; a 5 e a 6 dependem da 4 (permissão `auth` concedida no install; npm embutido e helpers de geração/ponteiro); a 7 depende da 3 e da 5 (o delta da política inclui a seção `identity`). Até a change 6, o engine usa o node/npm do sistema, com o caminho do npm injetado.

## Decisões pendentes

- Validar `linux-arm64`, `darwin-arm64`, `darwin-x64` e `win32-x64` em CI (hoje só `linux-x64` é testado de ponta a ponta).
- Confirmar se os serviços com Datadog APM aceitam W3C `tracecontext` (ADR 0006).

## Decisões tomadas

- Idioma: mensagens e hints em pt-BR; o `code` do `CliError` é o identificador estável (i18n futuro sem quebrar contrato).
- Estágio 1 do boot lê um cache de manifestos (ADR 0002).
- CLI home separado por dono: `config.yaml` só preferências; estado da CLI em `state/` (ADR 0004).
- Política de addons (catálogo, registries confiáveis, tetos de permissão) embutida no fonte da CLI; community recebe grant do usuário até o teto, sem `auth` (ADR 0009).
- Telemetria: endpoint, `propagationTargets`, limite do outbox e amostragem na política; o usuário pode desligar a telemetria de uso, mas a auditoria de segurança segue ativa se a política mandar (ADRs 0005, 0006).
- Runtime embutido para 5 plataformas; PATH via bloco marcado com consentimento; pacotes internos publicados com versão fixa junto do `cli` (ADRs 0003, 0004, core 0001).
- Install em gerações do addon home com ponteiro atômico; scripts de instalação sempre desligados, exceto allowlist na política; npm usa a config do próprio usuário (core ADR 0002).

## Mapeado para o futuro

- Política de addons servida por um server (adapter remoto do `PolicySourcePort`, ADR 0009).
- Temas do usuário em `themes/` no CLI home.
- Armazenamento do token no keychain do SO (adapter de `TokenStorePort`, ADR 0008).
- Integração real com o IdP corporativo: adapter `open` do `BrowserPort`, validação de ID token/`userinfo`, keychain (ADR 0008).
- Node.js SEA (single executable application) no lugar do runtime em pacote (ADR 0003).
- Instaladores nativos por SO como alternativa ao bootstrap via npm (ADR 0003).
- Separação de `app/api`, `app/core` e `app/addons-examples` em repositórios Git distintos.
