# @modular-cli/addon-devin

Addon de exemplo que conversa com o [Devin](https://devin.ai) dentro da TUI da modular-cli. Ele inicia `devin acp` (Agent Client Protocol) pela porta `process` e mostra a conversa com os componentes do `@modular-cli/agent-client`: Markdown, chamadas de ferramenta com diff, pedidos de permissão, modos, modelos e sessões.

Testado com **Devin 3000.17.20** (ACP v1). As extensões do Devin que o addon conhece estão em [`docs/acp-extensions.md`](docs/acp-extensions.md).

## Instalar o Devin

Instale o Devin CLI e faça login nele uma vez, fora da modular-cli. Depois confirme que `devin --version` funciona no terminal. O addon usa o `devin` do `PATH`. Para outro executável, configure `binaryPath`. O arquivo precisa se chamar `devin`, porque é esse o executável concedido:

```bash
modular-cli config addon devin set binaryPath /opt/devin/bin/devin
```

Sem o Devin instalado, o comando mostra `NOT_FOUND/EXECUTABLE_NOT_FOUND` com essa dica e termina com código 4.

## Permissão

O manifesto declara só `permissions: { spawn: ["devin"] }`. Na instalação a partir do registry, conceda o executável:

```bash
modular-cli addon install @modular-cli/addon-devin --trust --grant-spawn devin
```

Com `--trust` sem `--grant-spawn`, o addon é instalado sem o executável, e o comando falha com `AUTH/CAPABILITY_DENIED`. Um diretório de desenvolvimento (`MODULAR_CLI_DEV_ADDONS`) recebe o executável declarado sem concessão.

## Comando

```bash
modular-cli devin                                   # nova conversa
modular-cli devin -- explique este repositório      # a mensagem vira o primeiro turno
modular-cli devin --continue                        # continua a sessão mais recente
modular-cli devin --resume                          # escolhe uma sessão na lista
modular-cli devin --resume <sessão>                 # retoma essa sessão
modular-cli devin --model <modelo>                  # inicia o Devin com esse modelo
```

`--continue` e `--resume` juntos falham com `VALIDATION/INVALID_ARGUMENT`. O comando só abre num terminal interativo. Com `CI=true`, `--json` ou sem TTY, ele falha com `VALIDATION/TUI_REQUIRED` (código 2) e não inicia o Devin.

## Teclas e comandos da conversa

O chat abre em tela cheia: o prompt, o status e as teclas ficam fixos embaixo, e a conversa rola acima. Ao sair, o terminal volta como estava.

![O addon devin respondendo um prompt, com o diff da edição e o pedido de permissão](../../../../docs/media/addons/devin.gif)

| Tecla ou comando | O que faz |
|---|---|
| `enter` | envia a mensagem |
| `esc` | interrompe o turno em andamento ou fecha uma lista |
| `shift+tab` | troca o modo (Code, Accept edits, Plan e outros que o Devin anunciar) |
| `ctrl+c` | encerra o Devin e sai |
| `pgup`, `pgdown` | rolam a conversa uma página |
| `@` | menciona um arquivo ou diretório do cwd; o Devin recebe o caminho absoluto |
| `/` | completa os comandos do Devin e os do cliente |
| `/model`, `/mode` | escolhe modelo ou modo numa lista |
| `/sessions` | abre outra sessão |
| `/exit` | encerra a sessão e sai com código 0 |

Num pedido de permissão, as opções aparecem na ordem que o Devin envia (por exemplo: permitir uma vez, aceitar edições, rejeitar); `esc` interrompe o turno.

## Teste contra o Devin real

`task devin:smoke` (na raiz do repositório) envia um prompt curto ao Devin instalado e espera `end_turn`. Ele usa a sua conta Devin e nunca roda em CI. `DEVIN_BIN` aponta outro executável e `DEVIN_SMOKE_LOGS=1` mostra os logs do Devin.

## Desenvolvimento

```bash
pnpm --dir app/addons-examples run build
MODULAR_CLI_DEV_ADDONS=app/addons-examples/packages/devin task cli -- devin
```

`demo/devin` é um agente ACP roteirizado que imita o Devin sem conta nem rede; a documentação o usa para gravar o GIF acima (`task docs:gifs`). Para vê-lo na TUI: `PATH="$PWD/app/addons-examples/packages/devin/demo:$PATH" MODULAR_CLI_DEV_ADDONS=app/addons-examples/packages/devin task cli -- devin`.

O tráfego gravado da TUI do Devin está em `fixtures/traffic/*.jsonl`. Para regravar, use `scripts/extract-traffic.py` sobre um log de `strace`; o script limpa caminhos, tokens, saídas de hooks e skills locais. O teste `src/devin-traffic.contract.test.ts` reproduz essas gravações contra o transcript.
