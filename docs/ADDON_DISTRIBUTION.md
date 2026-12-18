# Distribuição e Ciclo de Vida de Addons

Como a `modular-cli` instala, atualiza, administra, remove e cria addons com segurança usando gerações atômicas, política embutida e a configuração npm do usuário.

## Addon home e gerações

A CLI mantém um projeto npm dedicado em `~/.modular-cli/addons/` (ou `$MODULAR_CLI_HOME/addons/`), organizado em **gerações**:

```text
~/.modular-cli/
├── config.yaml                  # dono: usuário (edições pontuais preservando comentários)
├── state/
│   ├── addons.json              # dono: CLI (enabled, origin, selector, installedAt, grants)
│   └── secrets.json             # dono: CLI (modo 0600; segredos de addons)
├── locks/
│   ├── addons.lock              # lock consultivo do SO (ordem total: addons -> config -> secrets)
│   └── addons.journal           # journal de commit para recuperação idempotente após crash
└── addons/
    ├── current                  # ponteiro atômico com o número da geração ativa
    ├── manifest-cache.json      # cache derivável dos manifestos (estágio 1 do boot)
    └── generations/
        ├── 6/                   # geração anterior + state-before.json (alvo de rollback)
        └── 7/                   # geração ativa (package.json, package-lock.json, node_modules/)
```

- Toda instalação, atualização ou remoção prepara uma nova geração `generations/<n>.tmp/`, valida o manifesto em um **processo filho** isolado e confirma trocando `addons/current` atomicamente.
- Leitores ativos mantêm um lease compartilhado na geração em uso; a coleta de gerações antigas só remove diretórios após obter lease exclusivo.

## Publicando um addon

1. Declare `@modular-cli/sdk` (e `@modular-cli/tui-components`, se tiver TUI) em `peerDependencies` com a faixa compatível (por exemplo `^0.1.0`; enquanto a CLI for publicada como `-dev`, use `>=0.1.0-0 <0.2.0`, porque um SDK prerelease não satisfaz `^0.1.0`). A CLI usa essa faixa para selecionar a maior versão compatível com o SDK do host.
2. Publique o pacote pré-compilado (`dist/`) e **não dependa de scripts de instalação** (`preinstall`, `install`, `postinstall`): eles nunca executam por padrão.
3. Para começar um novo projeto já no padrão FCIS:

```bash
modular-cli init addon ./meu-addon --id meu-addon --package @acme/meu-addon --prefix meuaddon
```

## Instalação, scripts e configuração npm

```bash
modular-cli addon install @modular-cli/addon-skills
modular-cli addon install @acme/addon-x@^1.0.0
modular-cli addon install ./dist/acme-addon-x-1.0.0.tgz --trust
modular-cli addon install @acme/addon-x --registry http://localhost:48873/
```

- A CLI executa o `npm` com a **configuração do próprio usuário** (`~/.npmrc` / `NPM_CONFIG_USERCONFIG`), sobrescrevível por operação com `--registry <url>`.
- O `npm` roda sempre com `--ignore-scripts --legacy-peer-deps --save-exact --no-audit --no-fund`.
- **Install scripts allowlist:** apenas addons `official` cujo item no catálogo da política liste `installScripts` executam `npm rebuild <pacotes> --foreground-scripts` **após** o commit. Se falhar, o commit é mantido e a CLI sugere `modular-cli addon rollback`.

## Catálogo, confiança e consentimento

O nível de confiança nunca é gravado em disco — é recalculado a cada execução a partir da política embutida (ADR 0009) e do host `resolved` do `package-lock.json`:

- **`builtin`**: módulos e addons embutidos na release da CLI.
- **`official`**: listado no catálogo da política **e** resolvido de um host em `trustedRegistries`.
- **`community`**: qualquer outro pacote (incluindo `.tgz` locais e pacotes do catálogo baixados de um registry não confiável). Nunca recebe `auth`.

Antes do commit, addons `community` exigem **consentimento**:
- Em modo TUI, a tela de consentimento exibe confiança, origem, permissões declaradas × efetivas e caixas de seleção para cada variável de ambiente.
- Em modo headless (`--json`, `--no-tui` ou sem TTY), exige `--trust` e `--grant-env VAR1,VAR2`; caso contrário falha com `AUTH/CONSENT_REQUIRED` (código de saída `3`) sem confirmar nada.

## Atualização, remoção, rollback e administração

```bash
modular-cli addon update                       # atualiza todos os addons de registry em uma transação
modular-cli addon update @acme/addon-x         # atualiza um addon específico
modular-cli addon uninstall @acme/addon-x      # remove pacote, estado, cache e segredos (mantém config.yaml)
modular-cli addon rollback                     # restaura a geração anterior e seu state-before.json
modular-cli addon list                         # lista módulos, built-ins e addons (válidos ou inválidos)
modular-cli addon disable @acme/addon-x        # desabilita sem remover (módulos não podem ser desabilitados)
modular-cli addon enable @acme/addon-x         # reabilita
modular-cli addon permissions @acme/addon-x --grant-env VAR --revoke-env OUTRA
```

## Desenvolvimento local sem publicar

Diretórios locais não são aceitos por `addon install` (`VALIDATION/INVALID_INSTALL_SPEC`). Use `MODULAR_CLI_DEV_ADDONS`:

```bash
MODULAR_CLI_DEV_ADDONS=./meu-addon modular-cli meuaddon hello
```

Para reexecutar o comando a cada build, use `--watch` como primeiro argumento. Em um terminal, mantenha a compilação em andamento (`pnpm run dev` no projeto gerado por `init addon`); no outro:

```bash
MODULAR_CLI_DEV_ADDONS=./meu-addon modular-cli --watch meuaddon hello
```

A CLI observa o `package.json` e o diretório do ponto de entrada (normalmente `dist/`), reinicia o comando depois de 300 ms sem novas alterações e mantém a observação mesmo quando uma execução falha. Ctrl+C cancela a execução em andamento; com a CLI aguardando, encerra. `--watch` não funciona em CI. Em sistemas de arquivos sem eventos, `MODULAR_CLI_WATCH_INTERVAL=500` troca os eventos por varredura a cada 500 ms.
