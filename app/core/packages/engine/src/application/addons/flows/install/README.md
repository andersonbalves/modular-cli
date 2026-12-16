# Fluxo de instalação de addon (piloto flow-first)

Entrada de instalação da porta de administração de addons (`context.addons`).
[`flow.ts`](./flow.ts) resolve os provedores adiados de npm e inspetor uma única
vez, chama o passo existente [`prepare.flow.ts`](../../prepare.flow.ts) e entrega a
transação preparada ao registro de handles do comando
([`prepared-handles.ts`](../../prepared-handles.ts)). A instalação em chamada única
confirma o handle pelo [`commit.flow.ts`](../../commit.flow.ts) existente com o
consentimento da requisição. Nenhuma decisão de política, consentimento ou journal
é duplicada aqui.

- Diagrama: [flow.mmd](./flow.mmd)
- Orquestração que hospeda o fluxo: [`addon-admin.ts`](../../addon-admin.ts)
- Provedores concretos: criados por
  [`bootstrap/deferred-providers.ts`](../../../../bootstrap/deferred-providers.ts) e
  injetados pelo `wire.ts` da cli; nunca escolhidos neste diretório (REQ-GATE-11,
  [ADR 0011](../../../../../../../../../docs/adr/0011-flow-directories-and-lazy-composition.md)).

Este diretório é o piloto da convenção de diretórios de fluxo; a verificação
`flow-navigation` de `pnpm run boundaries` exige `flow.ts`, `flow.mmd`, este README
e links válidos para os testes (REQ-GATE-12). Os demais fluxos de `application/`
mantêm a estrutura atual.

## Rastreabilidade

| Requisito | Código | Evidência |
| :--- | :--- | :--- |
| `REQ-INST-02` | `flow.ts`, `prepare.flow.ts` | [flow.test.ts](./flow.test.ts), [prepare-commit.flow.test.ts](../../prepare-commit.flow.test.ts) |
| `REQ-INST-07` | `flow.ts`, `commit.flow.ts` | [flow.test.ts](./flow.test.ts), [prepare-commit.flow.test.ts](../../prepare-commit.flow.test.ts), [consentimento.feature](../../../../../../../acceptance/features/consentimento.feature) |
| `REQ-INST-12` | `flow.ts`, `prepare.flow.ts` | [operacoes-concorrentes.feature](../../../../../../../acceptance/features/operacoes-concorrentes.feature) |
| `REQ-MOD-05` | `flow.ts`, `addon-admin.ts`, `prepared-handles.ts` | [module-writes.test.ts](../../../admin-reads/module-writes.test.ts), [conformance.test.ts](../../../../../test/model/conformance.test.ts) |
| `REQ-MOD-06` | `prepared-handles.ts`, `abort-prepared.ts` | [module-writes.test.ts](../../../admin-reads/module-writes.test.ts), [prepared-handle.test.ts](../../../../domain/install/prepared-handle.test.ts), [conformance.test.ts](../../../../../test/model/conformance.test.ts) |
| `REQ-GATE-11` | `bootstrap/deferred-providers.ts`, `scripts/boundaries.ts` | [deferred-providers.test.ts](../../../../bootstrap/deferred-providers.test.ts), [composition.test.ts](../../../../../../../test/gates/composition.test.ts), [module-load.gate.test.ts](../../../../../../cli/test/module-load.gate.test.ts) |
| `REQ-GATE-12` | `scripts/boundaries.ts` | [navigation.test.ts](../../../../../../../test/gates/navigation.test.ts) |
