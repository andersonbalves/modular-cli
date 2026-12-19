# Como contribuir

Obrigado por ajudar com o `modular-cli`. Este guia diz **como** contribuir; o que o projeto é e como rodá-lo está no [`README.md`](README.md), e as regras para agentes de código estão no [`AGENTS.md`](AGENTS.md). Os dois dizem a mesma coisa sobre o fluxo de trabalho: se divergirem, vale o `AGENTS.md`, e vale abrir um PR corrigindo este guia.

## Antes de começar

```sh
task setup                  # confere as ferramentas, sobe o Verdaccio e instala os projetos
task cli -- --help          # compila e roda a CLI com o diretório de desenvolvimento
```

O repositório tem três projetos pnpm independentes (`app/api`, `app/core`, `app/addons-examples`), mais o site em `app/docs`. Eles se enxergam só pelo registro local (Verdaccio): **nunca importe código de um projeto a partir de outro**. O desenho está na [seção de arquitetura](app/docs/content/docs/arquitetura/index.mdx) do site.

## Toda mudança de comportamento passa pelo OpenSpec

Uma mudança que altera o que a CLI faz, o que um Addon pode contar do SDK ou o que a documentação promete **começa numa change do OpenSpec**, não no código. A change reúne a proposta, as especificações (deltas), o desenho e a lista de tarefas, e é revisada antes de implementar.

1. **Proponha** a change (`/opsx:propose` ou `openspec-propose`) e revise os artefatos.
2. **Aplique** em um branch criado a partir do `main` remoto:
   ```sh
   git fetch origin && git switch -c <tipo>/<id-da-change> origin/main
   ```
   Nunca aplique direto no `main`. Faça **commits atômicos** (uma tarefa, ou um grupo coerente), em Conventional Commits: `tipo(escopo): assunto`, com escopo em `api, core, examples, server, openspec, docs, skills`.
3. **Arquive** a change (`/opsx:archive`). Isso sincroniza as especificações.
4. **Abra o PR** contra o `main`, com tudo commitado (inclusive o arquivamento):
   ```sh
   git push -u origin <branch>:<branch>
   gh pr create --base main
   ```

Correções pequenas, ajustes de texto e manutenção que não mudam comportamento podem ir direto num PR, sem change. Na dúvida, abra uma change.

Cada requisito tem um identificador `REQ-<ÁREA>-NN`, e cada tarefa nomeia o teste que falha primeiro. Uma decisão arquitetural nova ganha uma ADR em [`docs/adr/`](docs/adr/README.md), com o próximo número.

## Pontos de atenção da revisão

- **Teste primeiro.** Escreva o teste que falha, depois o código (Red, Green, Refactor), com o núcleo puro antes da casca.
- **Núcleo funcional, casca imperativa.** `domain/` não toca `process`, relógio, disco nem `react`; o I/O fica em `adapters/`. `pnpm run boundaries` barra importações proibidas, e uma exceção às regras precisa ser justificada no desenho da change.
- **Erros são valores.** Falhas esperadas viram `Result` com `CliError`, nunca exceções.
- **Contratos públicos.** Mudar o SDK, os componentes TUI, o `apiVersion` do manifesto, os códigos de saída ou o envelope `--json` precisa dizer, na proposta, o efeito sobre os Addons existentes.
- **Idioma.** Código, artefatos do OpenSpec, `AGENTS.md`, `GLOSSARY.md` e ADRs em inglês; README, `docs/`, o site e as features Gherkin em PT-BR, com acentuação correta.
- **Vocabulário.** Use os termos do [`GLOSSARY.md`](GLOSSARY.md) (CLI, Host, Addon, Supervisor, Block).
- **Nomes de fluxo e de handler.** Use nomes descritivos e únicos no projeto: `<nome>.flow.ts`, `<nome>.flow.mmd`, `<módulo>.flows.ts`, `<módulo>.handlers.ts`. Nunca `flow.ts`, `flow.mmd`, `flows.ts` ou `handlers.ts` ([ADR 0011](docs/adr/0011-flow-directories-and-lazy-composition.md)).
- **Nunca commite um link de desenvolvimento.** `task dev:link` vale só na árvore de trabalho; os hooks de commit e push e a CI o recusam. Rode `task dev:unlink` antes de `task dev:sync-api`, de `task verify:isolation` e de qualquer commit que toque um lockfile.
- **Sem segredos.** Nada de tokens, chaves ou dados pessoais em código, testes, capturas ou GIFs.

## Testes e evidências

Cobertura mostra quais linhas rodaram, não qual teste protege qual regra. Por isso as verificações ligam código e requisitos às provas ([ADR 0012](docs/adr/0012-test-evidence-and-incremental-enforcement.md), [ADR 0015](docs/adr/0015-unit-twin-and-typed-test-suffixes.md)).

Todo arquivo com comportamento em `packages/*/src` tem um **teste gêmeo** ao lado (`regra.ts` e `regra.test.ts`). Os outros tipos de teste se declaram pelo sufixo:

| Sufixo | Tipo |
| :--- | :--- |
| `.test` | gêmeo unitário do arquivo de mesmo nome |
| `.int.test` | integração: vários módulos, sistema de arquivos ou registro reais |
| `.pbt.test` | propriedades; são os únicos que importam `fast-check` |
| `.contract.test` | contrato público ou do runtime |
| `.gate.test` | verificações do próprio projeto |

`.integration.test`, `.registry.test` e `.spec.test` não são usados. Se um arquivo novo não tem o que testar (ponto de entrada de processo, fixture, gerado), registre-o em `exempt` no `evidence.config.ts` do projeto, com o motivo; "coberto em outro lugar" não é motivo. `pnpm run evidence` lista o inventário e `task trace` mostra a rastreabilidade ([retrato](docs/RASTREABILIDADE.md)).

## Rodando as verificações

```sh
task check                  # formatação, lint, tipos, fronteiras, testes e cobertura de todos os projetos
task docs:check             # o mesmo para o site, mais a verificação dos exemplos de terminal
```

Os conjuntos pesados (`task check`, `test:coverage`, `task verify:isolation`, a aceitação e o build do site) iniciam muitos processos. Rode **um de cada vez**, em segundo plano, dentro de um limite de memória e em 4 CPUs, com a saída num log:

```sh
systemd-run --user --wait --pipe --same-dir -E PATH="$PATH" -E HOME="$HOME" \
  -p MemoryMax=10G -p MemorySwapMax=0 taskset -c 0-3 task check > "$LOG" 2>&1
```

Sem o limite, um processo fora de controle pode esgotar a memória e travar a máquina. A aceitação (`cd app/core && pnpm --filter modular-cli-acceptance run test`), `task docs:verify` e o build do site exigem o Verdaccio no ar (`task registry:up`).

## Documentação

O site fica em `app/docs` (`task docs:dev`, `task docs:build`). Os exemplos de terminal vêm da CLI real: não os escreva à mão, acrescente um cenário em `app/docs/scenarios/`. Decisões (ADRs), glossário e diagramas `*.flow.mmd` são importados do repositório, então altere o arquivo original.

Os GIFs de demonstração dos componentes são gerados por `task docs:gifs`, que precisa do [`agg`](https://github.com/asciinema/agg) instalado (o `task setup` só avisa se faltar). Só quem regenera os GIFs precisa dele.

## Dúvidas

Abra uma issue no GitHub (`gh issue create`). Os rótulos de triagem estão em [`docs/agents/triage-labels.md`](docs/agents/triage-labels.md).
