# Evidência de testes e rastreabilidade

Cobertura mostra quais linhas rodaram, não qual teste protege qual regra. Estas verificações ligam código e requisitos às provas, e passam a bloquear apenas onde já foram revisadas ([ADR 0012](adr/0012-test-evidence-and-incremental-enforcement.md)).

## Verificações

| Verificação | Comando | Quando roda | Configuração revisada |
| :--- | :--- | :--- | :--- |
| Inventário de testes por arquivo (`REQ-GATE-13`) | `pnpm run evidence` em cada projeto (`--list` mostra tudo) | `check` e pre-push | `app/*/evidence.config.ts` |
| Rastreabilidade de requisitos (`REQ-GATE-14`) | `task trace` (`-- --list` mostra os locais) | `task check` e pre-push | `scripts/traceability.config.ts` |
| Propriedades e modelo (`REQ-GATE-15`) | `pnpm exec vitest run packages/engine/test/model` em `app/core` | com os testes | [`test/model/README.md`](../app/core/packages/engine/test/model/README.md) |
| Piloto de mutação (`REQ-GATE-16`) | `task core:mutation -- --target … --test …` | sob demanda | [relatório](../app/core/docs/mutation-pilot.md) |

Retratos publicados: [rastreabilidade](RASTREABILIDADE.md) e o inventário de cada projeto ([api](../app/api/test-evidence.md), [core](../app/core/test-evidence.md), [addons-examples](../app/addons-examples/test-evidence.md)).

O projeto `app/docs` fica fora do inventário por arquivo: a documentação não exige BDD, TDD nem E2E. Os testes unitários das regras determinísticas (cenários, validação de captura, mapeamento da referência e texto do terminal) estão ligados na [tabela do fluxo de captura](../app/docs/src/application/documentation/flows/capture-examples/README.md); `REQ-DOC-01`, `REQ-DOC-02`, `REQ-DOC-04` e `REQ-GATE-17` são verificados pela exportação e por revisão manual e estão no `baseline` da rastreabilidade.

## O que bloqueia hoje

Só o piloto de instalação:

- **Inventário** (`app/core`): arquivo com comportamento sem teste gêmeo nem mapeamento, e mapeamento órfão ou falso, em `domain/install/`, `domain/policy/` e `application/addons/` do engine.
- **Rastreabilidade**: `REQ-INST-*` sem evidência, duplicado ou desconhecido, e link quebrado em tabela de fluxo do engine.

`api` e `addons-examples` estão em modo relatório. O restante aparece como `warning`, inclusive a dívida registrada em `baseline`. Os limites de cobertura não mudaram.

## Como classificar um arquivo novo

1. Prefira o teste gêmeo (`regra.ts` → `regra.test.ts`).
2. Se uma suíte já cobre o comportamento, adicione o arquivo ao grupo em `evidence.config.ts`. A ferramenta recusa o mapeamento se o teste não importar o arquivo; confira também que ele o exercita.
3. Se não há o que testar (ponto de entrada de processo, fixture, gerado), registre em `exempt` com o motivo. Barrels e arquivos só de tipos são reconhecidos sozinhos.

## Ampliar ou reverter

- **Ampliar**: acrescente o caminho em `enforced` (ou a regra em `blocking`) num PR próprio, depois de revisar o relatório do escopo.
- **Reverter para relatório**: `enforced: []` no `evidence.config.ts` do projeto e `blocking: []` em `scripts/traceability.config.ts`. As verificações continuam rodando, sem falhar.
