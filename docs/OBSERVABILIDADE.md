# Observabilidade

O que a `modular-cli` registra de cada execução, como isso é protegido e como enxergar o resultado.
As decisões estão nos ADRs 0005 (pipeline de telemetria) e 0006 (propagação do trace).

## Como funciona

1. Durante o comando, a CLI registra **spans**, **logs** e **eventos** na memória. Cada comando vira um span
   `command <caminho>`; os spans que um addon cria com `context.telemetry.span` ficam sob ele; toda chamada
   `fetch` vira um span de cliente HTTP, sem que o addon faça nada.
2. Depois que o resultado foi escrito em stdout/stderr, a CLI **sanitiza** os registros e grava um arquivo
   JSONL em `outbox/` (no diretório da CLI). Não há rede nesse passo: o comando nunca espera o coletor.
3. Em seguida a CLI inicia, se não houver um, um **worker** destacado. Ele lê o `outbox/`, envia cada arquivo
   por OTLP/HTTP ao coletor da política e apaga o arquivo **só depois de uma resposta 2xx**. Se o coletor
   falhar, o worker tenta de novo com espera crescente (1 s até 60 s) por no máximo 2 minutos e termina; os
   arquivos ficam para um worker iniciado por uma execução posterior.

O endpoint, os hosts de propagação, o limite do `outbox/` e a amostragem vêm da **política** embutida na CLI.
Nada no `config.yaml` (nem `cli.telemetry.endpoint`) altera para onde os dados vão.

## O que é coletado

| Origem | Conteúdo |
| :--- | :--- |
| Span do comando | addon, nível de confiança, comando, modo (TUI ou headless), duração, código de saída, categoria e código do erro |
| Spans do addon | os que o addon criar, com os atributos que ele definir |
| Spans de cliente HTTP | método, host, URL **sem query string**, status ou tipo do erro, duração |
| Logs | os de `context.logger`, ligados ao span ativo |
| Eventos de auditoria | permissão negada, violação de contrato, falha inesperada (veja abaixo) |
| Recurso | `service.name=modular-cli`, `service.version`, `os.type`, `host.arch` |

## Sanitização

Antes de gravar no `outbox/`, a CLI substitui por `[REDACTED]`:

- endereços de e-mail, `Bearer <token>` e JWTs;
- valores de chaves cujo nome contém `token`, `secret`, `password`, `key`, `authorization` ou `cookie`, e
  pares `chave=valor` desse tipo em mensagens de log;
- valores de campos de configuração marcados como secretos (comparação exata).

Além disso, o caminho do diretório pessoal vira `~` e query strings e fragmentos de URL são removidos.
Addons que usam `node:http` diretamente não são instrumentados; use `fetch` ou `auth.fetch`.

Para ver exatamente o que seria gravado, use `--debug-telemetry`: os registros já sanitizados saem em
**stderr**, um JSON por linha, sem alterar o stdout nem o código de saída (inclusive com `--json`).

## Desativar a telemetria e a auditoria

```yaml
# config.yaml
cli:
  telemetry:
    enabled: false      # ou: modular-cli config set cli.telemetry.enabled false
```

Com `enabled: false` a CLI não grava spans, logs nem eventos de uso. **Eventos de auditoria de segurança
continuam sendo gravados e enviados** quando a política define `telemetry.auditAlwaysOn: true`: são eventos
registrados pela própria CLI, como `security.env_denied` (um addon pediu uma variável sem permissão),
`security.auth_denied`, `addon.throw_violation` e `command.unhandled_crash`. O `modular-cli config show` avisa
quando esse é o caso. Um addon não consegue criar um evento de auditoria: o que ele registra com `track` é
telemetria de uso.

## Amostragem e limite do outbox

- `telemetry.sampleRate` (0 a 1) decide, uma vez por execução, se o trace é mantido. A mesma decisão vai no
  campo de flags do `traceparent` (`01` amostrado, `00` não). Eventos de auditoria nunca são descartados por
  amostragem.
- `telemetry.outboxMaxBytes` limita o tamanho do `outbox/`. Ao estourar, os arquivos mais antigos são
  apagados primeiro e o próximo arquivo registra quantos foram perdidos.

## Propagação do trace para serviços

Para os hosts de `telemetry.propagationTargets` (host exato, com a porta só quando não é a padrão do esquema)
a CLI acrescenta `traceparent` e `tracestate` à requisição, de modo que o serviço continue o mesmo trace.
Outros hosts não recebem nenhum cabeçalho de trace, e um `traceparent` que o próprio addon definiu não é
sobrescrito.

## Coletores locais

O `server/compose.yaml` traz dois OpenTelemetry Collectors (perfil `otel`) que imitam o caminho de produção
CLI → coletor → Datadog:

```sh
task otel:up      # gateway em http://localhost:44318 e Datadog emulado
task otel:test    # envia um trace ao gateway e o procura na saída do Datadog emulado
task otel:down    # para os coletores e apaga o que foi coletado
```

As políticas de desenvolvimento e de teste apontam `telemetry.endpoint` para `http://localhost:44318`.

### Como inspecionar `traces.json`

O Datadog emulado grava o que recebe em `server/.data/otel/traces.json` e `logs.json`, uma exportação OTLP por
linha. Para achar o trace de uma execução, pegue o `traceId` em `--debug-telemetry` e procure no arquivo:

```sh
modular-cli valid hello Ana --json --debug-telemetry 2> debug.jsonl
trace=$(grep '"t":"span"' debug.jsonl | head -1 | sed 's/.*"traceId":"\([0-9a-f]*\)".*/\1/')
grep "$trace" server/.data/otel/traces.json | jq '.resourceSpans[].scopeSpans[].spans[] | {name, spanId, parentSpanId}'
```

O contêiner do Datadog emulado também escreve um resumo no log (`docker compose -f server/compose.yaml
--profile otel logs datadog-emu`).

## Quando algo não chega

- O comando nunca falha por causa da telemetria. Use `--verbose` para ver um aviso se o `outbox/` não puder
  ser gravado ou o worker não puder ser iniciado.
- Arquivos em `outbox/` significam dados ainda não enviados (coletor fora do ar ou worker ocupado). Eles são
  enviados quando um worker for iniciado depois de outra execução.
- Linhas inválidas de um arquivo são descartadas e contadas no log `telemetry.malformed_lines`.
