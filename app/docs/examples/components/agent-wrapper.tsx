import { AgentChatView } from "@modular-cli/agent-client";
import { exitCodeOf, type TuiViewProps } from "@modular-cli/sdk";

// O agente é iniciado só pela porta `process`; o manifesto precisa declarar `permissions.spawn: ["meu-agente"]`.
export const View = ({ context, onExit }: TuiViewProps) => (
  <AgentChatView
    process={context.process}
    agentName="Meu agente"
    start={{ executable: "meu-agente", args: ["acp"] }}
    cwd={process.cwd()}
    client={{ name: "meu-addon", version: "1.0.0" }}
    onDone={(resultado) => onExit(resultado.isOk() ? 0 : exitCodeOf(resultado.error))}
  />
);
