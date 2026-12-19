# Extensões ACP do Devin usadas pelo addon

Observado com Devin **3000.17.20**, protocolo ACP v1, capturado do tráfego entre a TUI e o filho `devin acp` (`fixtures/traffic/*.jsonl`, reproduzível com `scripts/extract-traffic.py` sobre um log de `strace -f -e trace=execve,read,write -s 1048576`). O `devin` lança o filho pelo próprio binário (não pelo PATH).

| Recurso | REQ | Mensagem | Fixture |
|---|---|---|---|
| Menções `@` | REQ-DEVIN-04 | Sem extensão. A TUI busca arquivos localmente e envia `@<caminho absoluto>` no texto de `session/prompt`; nenhum `resource_link`. | `mention-send` |
| Mid-turn | REQ-DEVIN-06 | Um segundo `session/prompt` enquanto o primeiro não respondeu. Habilitado por `agentCapabilities._meta."cognition.ai/midTurnPrompts": true`. | `midturn` |
| Shell `!cmd` | REQ-DEVIN-07 | `session/prompt` com `prompt: [{type:"text", text:"<cmd>", _meta:{"cognition.ai/userShellCommand": true}}]`. A saída chega como `tool_call` `kind: "execute"` e `tool_call_update` com `content` de texto. Habilitado por `"cognition.ai/userShellCommand": true`. | `shell` |
| Saída/status | REQ-DEVIN-08 | Notificação `_cognition.ai/output` com `{ channel, message, level: "info"\|"warn", sessionId }`. | `start` |
| Modo e modelo | REQ-AGENT-09 | `session/set_config_option` com `{ sessionId, configId: "mode"\|"model", value }`. Estado vem em `config_option_update` (`configOptions` com `category: "mode"\|"model"`) e `current_mode_update`. | `mode-model` |
| Cancelar | REQ-AGENT-07 | Notificação `session/cancel { sessionId }`; o prompt responde com `stopReason: "cancelled"`. | `cancel` |
| Permissão | REQ-AGENT-08 | Pedido `session/request_permission` com `options` (`allow_once`, `switch_accept_edits`, `switch_bypass`, `reject_once`) e `toolCall._meta."cognition.ai/permissionRule"`. | `edit-permission` |
| Retomar | REQ-DEVIN-03 | `session/list { cwd }`, depois `session/load { sessionId, cwd, mcpServers: [] , _meta }`. Habilitado por `loadSession: true`. | `resume` |
| Encerrar | — | `_cognition.ai/session/end { sessionId, reason, reloading }` ao sair. | `mode-model` |

## Notificações e pedidos que o addon ignora (REQ-DEVIN-05)

`_cognition.ai/mcp/serversChanged`, `_cognition.ai/revert/stepsUpdated`, `_cognition.ai/thinking_complete`, `_cognition.ai/turn_stats`, `_cognition.ai/agent_stopped`, `_cognition.ai/reads/promptHistory`, `_cognition.ai/reads/recentModelUids`, `_cognition.ai/rules/list`, `server/discover` e `prompts/list` (estes dois são do MCP, enviados pelo agente ao cliente na inicialização). `session/update` com `session_info_update`, `usage_update` e `available_commands_update` (comandos com `_meta."cognition.ai/icon"`/`category`) são ACP padrão.

## Fora do escopo

`cognition.ai/mentionTypes` anuncia 9 tipos (file, directory, git, rule, skill, plan, conversation, terminal, codemap), mas a TUI só usa file e directory. Pesquisa dos demais: `notes/pesquisas-pendentes.md`.
