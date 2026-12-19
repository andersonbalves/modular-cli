# @modular-cli/agent-client

Cliente para agentes que falam o [Agent Client Protocol](https://agentclientprotocol.com) (ACP), com a conversa desenhada pelos componentes do modular-cli. Serve de base para Addons que embrulham agentes de código (um "wrapper"): o Addon escolhe o executável, e o pacote cuida do resto.

## O que traz

- `AgentChatView`: chat com transcrição (markdown, pensamentos recolhidos, tool calls com diff, plano), linha de trabalho com tempo, pedido de permissão em fila, modos e opções de configuração, `esc` para interromper e `ctrl+c` para sair.
- `startAgent`: handshake ACP sobre a porta `process` do SDK (versão 1, sem sistema de arquivos nem terminal), login, abrir, retomar e listar sessões.
- Núcleo puro: `reduceTranscript`, `nextPhase`, a fila de permissões, `encodeMentions` e `turnTelemetry`.
- `AgentExtension`: ponto de extensão para mensagens fora do protocolo e para o completar por `@` (`mentions`).

## Uso

```tsx
<AgentChatView
  process={context.process}
  agentName="Meu agente"
  start={{ executable: "meu-agente", args: ["acp"] }}
  cwd={context.config.getCwd()}
  client={{ name: "meu-addon", version: "1.0.0" }}
  onDone={(resultado) => onExit(resultado.isOk() ? 0 : 130)}
/>
```

O manifesto do Addon precisa declarar `permissions.spawn: ["meu-agente"]`. O pacote nunca importa `node:child_process`.

## Privacidade

Prompts, respostas, caminhos e argumentos não vão para logs nem telemetria. `onTurn` recebe só contagens, duração e o motivo de parada. O texto do agente é sanitizado antes de ser desenhado.

Guia completo: `app/docs/content/docs/addons/agentes-acp.mdx`. Guia para agentes de código: `AGENTS.md`.
