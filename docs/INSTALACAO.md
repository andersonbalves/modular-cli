# Instalação e manutenção da CLI

Como instalar a `modular-cli`, usar a primeira execução, atualizar, reverter e desinstalar.
A instalação fica em `~/.modular-cli` (ou no diretório definido em `MODULAR_CLI_HOME`) e não depende do
Node.js instalado pelo usuário depois da primeira execução (ADR 0003 e ADR 0004).

## Requisitos

- Node.js 18 ou superior para executar o `npm install` e o launcher. Versões anteriores são recusadas com
  `LAUNCHER_NODE_TOO_OLD`.
- Plataformas com runtime embutido: `linux-x64`, `linux-arm64`, `darwin-x64`, `darwin-arm64` e `win32-x64`.
  Hoje só `linux-x64` é validado ponta a ponta; as demais têm testes estruturais.

## Instalação

```sh
npm install -g @modular-cli/cli
```

O pacote instalado pelo npm é apenas um launcher. Ele baixa, para a sua plataforma, o runtime com Node.js
e npm embutidos (`@modular-cli/runtime-<os>-<cpu>`) e não executa scripts de instalação. Por isso o
`--ignore-scripts` também funciona:

```sh
npm install -g --ignore-scripts @modular-cli/cli
```

## Primeira execução

```sh
modular-cli --version
```

Na primeira execução o launcher cria a instalação em `~/.modular-cli`:

- `runtime/<node-ver>/`: Node.js e npm embutidos;
- `versions/<cli-ver>/`: a aplicação, e `versions/current` apontando para ela;
- `bin/`: os atalhos `modular-cli` (POSIX) e `modular-cli.cmd` (Windows).

Depois disso o comando é executado com o runtime embutido. Se a instalação for interrompida antes de
`versions/current` ser gravado, a próxima execução recomeça a preparação sem deixar diretórios parciais.

### Adicionar `bin/` ao PATH

- **Em um terminal interativo**, a CLI pergunta se pode incluir `~/.modular-cli/bin` no PATH. Se aceitar,
  grava um bloco marcado (`# >>> modular-cli >>>` … `# <<< modular-cli <<<`) no perfil do shell: `~/.bashrc`,
  `~/.zshrc` ou `~/.config/fish/config.fish`. Nenhum outro conteúdo do arquivo é alterado.
- **Sem terminal interativo** (CI, scripts) nenhum perfil é alterado. As instruções para cada shell são
  impressas no stderr. Para bash, por exemplo:

  ```sh
  export PATH='/home/usuario/.modular-cli/bin':"$PATH"
  ```

- **Windows**: a CLI mostra o comando PowerShell para incluir `bin/` no PATH do usuário. A remoção automática
  do PATH no Windows ainda não existe (ver [Desinstalação](#desinstalação)).

## Atualização

```sh
modular-cli self update                    # última versão do canal latest
modular-cli self update --channel dev      # última versão do canal dev
modular-cli self update --version 1.2.3    # versão específica
```

A atualização instala a nova versão em um diretório temporário, executa `--version` com o runtime dela e só
então troca `versions/current`. Se a verificação falhar, a versão atual continua ativa. Outras execuções
da CLI que já estavam rodando continuam na versão com que começaram. Duas atualizações ao mesmo tempo
não são executadas: a segunda falha com `OPERATION_IN_PROGRESS`.

Atualizar não altera `addons/`, `state/` nem `config.yaml`. Na primeira execução de uma nova versão, a CLI
avisa sobre cada addon instalado cujo SDK declarado não é compatível com a versão nova; o aviso indica
`modular-cli addon update` como correção.

## Reverter e consultar

```sh
modular-cli self rollback   # volta para a versão anterior instalada
modular-cli self status     # versão ativa, Node.js, versões instaladas, canal e se bin/ está no PATH
```

Se não houver versão anterior, `self rollback` falha com `NOT_FOUND/NO_ROLLBACK_AVAILABLE` (código de saída 4).

Para diagnosticar a instalação sem alterá-la, use `modular-cli self doctor`
(ver [Diagnóstico](DIAGNOSTICO.md)).

## Desinstalação

```sh
modular-cli self uninstall --yes           # remove a instalação e mantém os seus dados
modular-cli self uninstall --yes --purge   # remove também os dados do usuário
```

- Sem `--yes` a desinstalação não remove nada e termina com código de saída 2 (`Confirme com --yes.`).
- A desinstalação remove o bloco marcado do PATH nos perfis de shell, `bin/`, `runtime/` e `versions/`.
- Mantém `config.yaml`, `state/` e `addons/`, a menos que `--purge` seja usado. Com `--purge` a pasta
  `~/.modular-cli` inteira é removida.
- O pacote `@modular-cli/cli` instalado pelo npm **não** é removido. Para desinstalá-lo, use
  `npm uninstall -g @modular-cli/cli`.
- Pendente: remover o `PATH` do usuário no Windows.

## Códigos de saída

| Código | Quando |
| :--- | :--- |
| 0 | Sucesso, inclusive "já atualizada" |
| 1 | Falha interna (por exemplo, `UPDATE_VERIFICATION_FAILED`, `CLI_HOME_UNAVAILABLE`) |
| 2 | Uso incorreto ou confirmação necessária (`CONFIRMATION_REQUIRED`) |
| 4 | Não encontrado (`VERSION_NOT_FOUND`, `NO_ROLLBACK_AVAILABLE`) |
| 5 | Conflito, como outra atualização em andamento (`OPERATION_IN_PROGRESS`) |
| 6 | Registry indisponível (`REGISTRY_UNAVAILABLE`) |

## Variáveis e arquivos

- `MODULAR_CLI_HOME`: muda o diretório da instalação (padrão `~/.modular-cli`).
- `config.yaml`: preferências que pertencem ao usuário; a CLI nunca reescreve esse arquivo sozinha.
- A configuração do npm do usuário (`~/.npmrc`, registry, proxy) é usada para baixar as versões.

Referências: [ADR 0003](adr/0003-bundled-node-runtime.md), [ADR 0004](adr/0004-cli-home-layout-and-self-update.md)
e a especificação `openspec/changes/runtime-distribution/specs/`.
