# Wrappers de agentes de código via ACP

> Estado: **implementado** pela change `add-devin-acp-addon`. As decisões estão nas ADRs [0022 — Process port and spawn permission](adr/0022-process-port-and-spawn-permission.md) e [0023 — Agent client and ACP wrappers](adr/0023-agent-client-and-acp-wrappers.md); a [0024](adr/0024-api-supplies-capabilities-addons-own-protocols.md) tirou o cliente da API: ele é a biblioteca de exemplo `@modular-cli/acp-kit` (`app/addons-examples/packages/acp-kit`). O exemplo é o addon `app/addons-examples/packages/devin`.

Situação dos pontos que este documento deixava em aberto:

| Ponto | Resolução |
| --- | --- |
| Comando só de TUI | `loadTui` sem `loadHeadless`. Fora de um terminal, o comando dá `VALIDATION/TUI_REQUIRED`. |
| Subprocessos e confiança | `permissions.spawn` com nomes de executáveis, consentimento como em `env` e `context.process` (ADR 0022). |
| Capacidades repassadas ao agente | O cliente não oferece ao agente leitura nem escrita de arquivos, nem terminal. O agente usa as próprias ferramentas e pede permissão pelo ACP. |
| Entrada multilinha | `PromptInput` em `tui-components`, com completar por `/` e `@`. |
| Desempenho de renderização | Reducer puro, `<Static>` para entradas encerradas e no máximo 30 redesenhos por segundo (ADR 0023). |
| Distribuição | O usuário instala o agente. O wrapper usa o executável do `PATH` ou `binaryPath`. |
| Versão do protocolo | ACP v1. Outra versão dá `VALIDATION/AGENT_INCOMPATIBLE`. |

Ainda aberto: prompts no meio do turno, comandos `!` e o canal de status do Devin (issue #32). O modo headless dos wrappers continua fora do escopo.
