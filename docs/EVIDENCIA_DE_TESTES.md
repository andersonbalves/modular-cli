# Evidência de testes e rastreabilidade

Cobertura mostra quais linhas rodaram, não qual teste protege qual regra. Estas verificações ligam código e requisitos às provas, e passam a bloquear apenas onde já foram revisadas ([ADR 0012](adr/0012-test-evidence-and-incremental-enforcement.md), [ADR 0015](adr/0015-unit-twin-and-typed-test-suffixes.md)).

## Verificações

| Verificação | Comando | Quando roda | Configuração revisada |
| :--- | :--- | :--- | :--- |
| Inventário e nomes de testes (`REQ-GATE-13`, `REQ-GATE-18`) | `pnpm run evidence` em cada projeto (`--list` mostra tudo) | `check` e pre-push | `app/*/evidence.config.ts` |
| Rastreabilidade de requisitos (`REQ-GATE-14`) | `task trace` (`-- --list` mostra os locais) | `task check` e pre-push | `scripts/traceability.config.ts` |
| Propriedades e modelo (`REQ-GATE-15`) | `pnpm exec vitest run packages/engine/test/model` em `app/core` | com os testes | [`test/model/README.md`](../app/core/packages/engine/test/model/README.md) |
| Piloto de mutação (`REQ-GATE-16`) | `task core:mutation -- --target … --test …` | sob demanda | [relatório](../app/core/docs/mutation-pilot.md) |

Retratos publicados: [rastreabilidade](RASTREABILIDADE.md) e o inventário de cada projeto ([api](../app/api/test-evidence.md), [core](../app/core/test-evidence.md), [addons-examples](../app/addons-examples/test-evidence.md)).

O projeto `app/docs` fica fora do inventário por arquivo: a documentação não exige BDD, TDD nem E2E. Os testes unitários das regras determinísticas (cenários, validação de captura, mapeamento da referência e texto do terminal) estão ligados na [tabela do fluxo de captura](../app/docs/src/application/documentation/flows/capture-examples/README.md); `REQ-DOC-01`, `REQ-DOC-02`, `REQ-DOC-04` e `REQ-GATE-17` são verificados pela exportação e por revisão manual e estão no `baseline` da rastreabilidade.

## O que bloqueia hoje

- **Inventário** (`api`, `core`, `addons-examples`): em todo `packages/`, arquivo com comportamento sem teste gêmeo e isenção órfã. O `baseline` dos três projetos está vazio.
- **Nome de arquivo de teste**: sufixo aposentado, teste sem arquivo de origem e `fast-check` fora de `.pbt.test`, em qualquer lugar.
- **Rastreabilidade**: apenas o piloto de instalação — `REQ-INST-*` sem evidência, duplicado ou desconhecido, e link quebrado em tabela de fluxo do engine.

O restante da rastreabilidade aparece como `warning`. Os limites de cobertura não mudaram.

## Como classificar um arquivo novo

1. Crie o teste gêmeo ao lado do arquivo (`regra.ts` → `regra.test.ts`). Ele exercita os exports do próprio arquivo, com os colaboradores substituídos nas portas.
2. Se não há o que testar (ponto de entrada de processo, fixture, gerado), registre em `exempt` com o motivo. Barrels e arquivos só de tipos são reconhecidos sozinhos. "Coberto em outro lugar" não é motivo.

## Nome do arquivo de teste

| Sufixo | Tipo |
| :--- | :--- |
| `.test` | gêmeo unitário do arquivo de mesmo nome |
| `.int.test` | integração: vários módulos, sistema de arquivos ou registry reais |
| `.pbt.test` | propriedades; são os únicos testes que importam `fast-check` |
| `.contract.test` | contrato público ou do runtime |
| `.gate.test` | verificações do próprio projeto |

`.integration.test`, `.registry.test` e `.spec.test` não são usados.

## Ampliar ou reverter

- **Ampliar**: acrescente o caminho em `enforced` (ou a regra em `blocking`) num PR próprio, depois de revisar o relatório do escopo.
- **Reverter para relatório**: `enforced: []` no `evidence.config.ts` do projeto e `blocking: []` em `scripts/traceability.config.ts`. As verificações continuam rodando, sem falhar.
