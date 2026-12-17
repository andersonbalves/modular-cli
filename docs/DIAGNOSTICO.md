# Diagnóstico e descoberta de comandos

Três consultas somente leitura para investigar um problema ou descobrir o que a CLI oferece.
Elas não criam o diretório da CLI, não recuperam operações interrompidas, não reconstroem o cache,
não importam o código de addons, não enviam telemetria e não acessam a rede
([ADR 0013](adr/0013-read-only-diagnostics-and-conformance-versioning.md)).

```sh
modular-cli self doctor                 # saúde da CLI
modular-cli self commands               # comandos disponíveis
modular-cli self describe config get    # um comando
```

Todas aceitam `--json`. Uma consulta concluída termina em 0, mesmo que aponte problemas.

| Código | Quando |
| :--- | :--- |
| 0 | A inspeção terminou |
| 1 | Não foi possível ler os arquivos (`INTERNAL/UNEXPECTED_FAILURE`, "Falha no diagnóstico.") |
| 2 | Uso incorreto (argumento ou opção a mais, `describe` sem caminho) |
| 4 | O caminho não está no catálogo (`NOT_FOUND/COMMAND_NOT_FOUND`) |

## `self doctor`

```text
✔ runtime: CLI 1.2.0, SDK 1.2.0, Node.js 26.15.0 (linux).
✔ home: Diretório da CLI em /home/ana/.modular-cli.
✔ config: config.yaml válido.
⚠ cache: O cache está desatualizado.
  Execute modular-cli addon list para reconstruir o cache.
? registry-reachability: O diagnóstico não acessa a rede.
```

Com `--json`, `data.checks` é uma lista sempre na mesma ordem:

| `check` | O que olha |
| :--- | :--- |
| `runtime` | versões da CLI, do SDK e do Node.js, e a plataforma |
| `home` | se o diretório da CLI existe |
| `config` | `config.yaml` |
| `state` | `state/addons.json` |
| `addons` | a geração ativa de addons |
| `cache` | o cache de manifestos |
| `registry` | os hosts de registry do `.npmrc` global e do usuário e das variáveis `npm_config_*`, sem credenciais |
| `registry-reachability` | sempre `unavailable`: nada é testado na rede |
| `recovery` | operação de addons interrompida |

Cada item tem `check`, `status` (`ok`, `warning`, `error` ou `unavailable`), `code` (estável, use-o em
scripts), `message` (PT-BR, pode mudar) e, quando há o que fazer, `nextStep`. `unavailable` significa
que não há evidência: não é o mesmo que saudável. `SNAPSHOT_CHANGED` indica que os arquivos mudaram
durante a leitura; execute de novo.

O `registry` não considera o `.npmrc` embutido no npm nem `.npmrc` de projeto, e valores com
`${VARIAVEL}` não são expandidos.

## `self commands` e `self describe`

`data` de `self commands` é o catálogo, versionado por `catalogVersion` (independente do envelope
`schemaVersion`):

```json
{
  "catalogVersion": 1,
  "partial": false,
  "commands": [
    {
      "path": ["self", "doctor"],
      "summary": "Verifica a saúde da CLI sem alterar nada",
      "examples": ["modular-cli self doctor --json"],
      "origin": { "kind": "host", "addonId": "self-manager", "packageName": "@modular-cli/self-manager" },
      "arguments": [],
      "options": [],
      "outputs": "health-report",
      "requirements": { "auth": false, "env": [] },
      "effects": "read-only"
    }
  ],
  "diagnostics": []
}
```

- `effects` e `outputs` valem `"unknown"` quando o host não pode garantir: **desconhecido não é
  somente leitura**.
- `partial: true` indica que algum comando pode faltar. `diagnostics` diz por quê: `ADDON_DISABLED`,
  `ADDON_METADATA_STALE`, `ADDON_INVALID`, `ADDON_BLOCKED`, `ADDON_HOME_UNAVAILABLE`,
  `CACHE_UNAVAILABLE`, `JOURNAL_PENDING_RECOVERY`, `DEV_ADDONS_NOT_INSPECTED` ou `SNAPSHOT_CHANGED`.
- Os addons aparecem a partir do cache de manifestos. Logo depois de instalar a CLI ou atualizá-la,
  o catálogo pode sair parcial até um comando comum (como `modular-cli addon list`) reconstruir o cache.
- O catálogo nunca inclui valores de configuração, segredos ou tokens.

`self describe <caminho...>` devolve `{ "catalogVersion", "partial", "command" }`, com o mesmo
formato de `commands[]`. Um addon chamado `doctor` não conflita: a raiz `self` é reservada.
