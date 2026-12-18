# Oportunidade: wrappers de agentes de código via ACP

> Estado: **ideia registrada, sem change aberta**. Nada aqui é contrato. As descrições do protocolo vêm de memória e devem ser conferidas na especificação oficial do ACP (Agent Client Protocol) antes de qualquer spec.

## A ideia

Addons que funcionam como **wrappers** de CLIs de agentes de código (Claude Code, Devin CLI, Codex e outros) usando o ACP. O wrapper inicia o agente como subprocesso, fala o protocolo por stdio e desenha a conversa com a identidade visual da CLI.

Escopo assumido:

- **Somente modo TUI.** Quem quiser o modo headless continua usando a CLI original do agente. O wrapper acrescenta uma experiência integrada, não substitui a ferramenta.
- Mais de um agente com a mesma aparência, porque a tradução de eventos do protocolo para componentes é compartilhada.
- Espaço para funcionalidades que só a integração oferece (por exemplo, trocar de agente sem sair da CLI, ou usar a configuração e a autenticação do Host).

## Por que vale a pena

- A identidade visual deixa de depender de cada ferramenta: todos os agentes aparecem com o mesmo tema, atalhos e comportamento de `esc` e `ctrl+c`.
- Os componentes criados para agentes são genéricos e servem a qualquer Addon (diff, transcrição rolável, entrada multilinha).
- Por ser só TUI, a oportunidade **não exige** streaming no modo headless nem alteração do envelope `--json` (REQ-CMD-07).

## O que o protocolo sugere (a confirmar)

O agente envia atualizações de sessão (mensagem em partes, raciocínio, chamadas de ferramenta com status e localização, plano) e pode pedir permissão ao cliente antes de agir. Isso se traduz em:

| Necessidade | Componente | Genérico? |
| --- | --- | --- |
| Mensagem do agente em streaming | `Markdown`, `StreamingText` | sim |
| Raciocínio recolhível | `Collapsible` | sim |
| Chamada de ferramenta (tipo, status, locais) | `ToolCallCard` | parcial |
| Edição de arquivo | `DiffView` | sim |
| Saída de terminal embutida | `TerminalOutput` | sim |
| Plano ou lista de tarefas | `TaskList` | sim |
| Pedido de permissão | `PermissionPrompt` sobre `SelectList` | parcial |
| Comandos, modo e modelo | `CommandPalette`, `Selector` | sim |
| Conversa longa com rolagem | `Transcript` / `ScrollView` | sim |
| Prompt multilinha com histórico | `PromptInput` | sim |

Divisão proposta:

```
tui-components      componentes genéricos (esta lista, exceto os "parciais")
lib de cliente ACP  protocolo, sessão, tradução evento -> componente
addon-<agente>      configuração do agente, comando, atalhos próprios
```

O `TaskList` e a `ProgressBar` nascem na change `add-visual-foundation`; o restante depende dela.

## Pontos a decidir quando for implementar

1. **Comando só de TUI.** Depende de `loadHeadless` opcional, previsto em `add-visual-foundation`.
2. **Subprocessos e confiança.** O manifest hoje declara apenas `auth` e `env`. Um wrapper dispara outro processo e pode repassar acesso a arquivos e terminal ao agente. Para Addons de terceiros isso pede uma permissão `spawn` explícita com consentimento; para os oficiais pode ser apenas política.
3. **Capacidades repassadas ao agente.** Decidir se o cliente oferece leitura e escrita de arquivos e terminal ao agente, e com quais limites e confirmações.
4. **Entrada multilinha.** O `TextInput` atual tem uma linha; o `PromptInput` precisa de edição, histórico e atalhos que não colidam com as teclas reservadas.
5. **Desempenho de renderização.** Streaming rápido em Ink exige limitar redesenhos e evitar reconstruir a transcrição inteira a cada parte.
6. **Distribuição.** Quem instala o agente, onde ele fica e como o wrapper o encontra (binário no PATH, pacote npm, caminho configurado).
7. **Versão do protocolo.** Fixar a versão suportada e como o wrapper reage a um agente incompatível.

## Dependências

```
add-visual-foundation  ->  add-showcase-addon  ->  componentes de agente  ->  cliente ACP  ->  addons-<agente>
                           (galeria para ver os componentes ao vivo)
```

O modo `--watch` e a galeria do showcase aceleram o desenvolvimento dos componentes de agente, porque permitem ajustá-los vendo o resultado no terminal.

## Fora do escopo desta oportunidade

- Modo headless dos wrappers e eventos em NDJSON.
- Reimplementar as funcionalidades dos agentes: o wrapper apresenta e integra, o agente continua responsável por raciocinar e agir.
