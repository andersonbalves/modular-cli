# Protótipo MCP de consultas do host

Ferramenta de desenvolvimento, não publicada e desligada por padrão. Um servidor MCP
por stdio expõe somente `self_commands` e `self_describe`, as consultas de leitura
`self commands` e `self describe`. Nada escuta na rede e a CLI normal não carrega
nenhum módulo daqui.

## Como experimentar

```sh
cd app/core
pnpm run build
echo '{ "version": 1, "tools": ["self_commands", "self_describe"] }' > /tmp/grants.json
node experimental/mcp/bin.ts --grants /tmp/grants.json
```

Configure o cliente MCP local para executar o último comando. `MODULAR_CLI_HOME`
escolhe o diretório inspecionado; não use um diretório com credenciais de produção.

## Permissão

As consultas do host não têm Grant nem Consent de addon, então o protótipo tem a sua:
o arquivo de grants, relido a cada listagem e a cada chamada. Sem `--grants`, com
arquivo ilegível, fora do formato ou sem a tool, a chamada é negada com
`AUTH/CAPABILITY_DENIED`, sem perguntar nada. Apagar o nome do arquivo revoga.

## Erros

A resposta de erro traz apenas `category` e `code`, sem mensagem, causa ou saída de
processo, e a sessão continua.

| Condição | Código |
| :--- | :--- |
| Argumentos fora do schema | `VALIDATION/SCHEMA_VALIDATION_FAILED` |
| Tool não revisada ou fora do catálogo | `NOT_FOUND/COMMAND_NOT_FOUND` |
| Não concedida | `AUTH/CAPABILITY_DENIED` |
| Falha do host | a categoria e o código do host |
| Saída fora do schema | `INTERNAL/UNEXPECTED_FAILURE` |

## Limitações

- Duas tools, só em stdio; sem resources, prompts ou execução de comandos.
- O resultado de `self_commands` traz resumos e descrições escritos por addons
  instalados. Um cliente com modelo de linguagem deve tratá-los como dados, não como
  instruções.
- Quem pode escrever no arquivo de grants pode conceder as tools.
- A saída inválida só é exercitada em teste com host substituído
  ([call.test.ts](./call.test.ts)).

## Remoção

Apague `experimental/mcp/`, `experimental/features/mcp-consultas.feature`,
`experimental/steps/mcp.ts`, `experimental/shipped.test.ts`, o bloco `REQ-MCP-01` de
`packages/cli/test/module-load.gate.test.ts` e as dependências
`@modelcontextprotocol/*` de `experimental/package.json`. Não há dados a migrar.

## Rastreabilidade

| Requisito | Código | Evidência |
| :--- | :--- | :--- |
| `REQ-MCP-01` | `tools.ts`, `server.ts`, `bin.ts` | [tools.test.ts](./tools.test.ts), [call.test.ts](./call.test.ts), [shipped.test.ts](../shipped.test.ts), [module-load.gate.test.ts](../../packages/cli/test/module-load.gate.test.ts), [mcp-consultas.feature](../features/mcp-consultas.feature) |
| `REQ-MCP-02` | `call.ts`, `grants.ts`, `schema.ts` | [call.test.ts](./call.test.ts), [tools.test.ts](./tools.test.ts), [mcp-consultas.feature](../features/mcp-consultas.feature) |

Fluxo: [mcp.flow.mmd](./mcp.flow.mmd).
