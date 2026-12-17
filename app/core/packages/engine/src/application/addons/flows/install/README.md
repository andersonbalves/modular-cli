# Fluxo de instalação de addon (piloto flow-first)

Entrada de instalação da porta de administração de addons (`context.addons`).
[`install.flow.ts`](./install.flow.ts) resolve os provedores adiados de npm e inspetor uma única
vez, chama o passo existente [`prepare.flow.ts`](../prepare/prepare.flow.ts) e entrega a
transação preparada ao registro de handles do comando
([`prepared-handles.ts`](../../prepared-handles.ts)). A instalação em chamada única
confirma o handle pelo [`commit.flow.ts`](../commit/commit.flow.ts) existente com o
consentimento da requisição. Nenhuma decisão de política, consentimento ou journal
é duplicada aqui.

- Diagrama: [install.flow.mmd](./install.flow.mmd)
- Orquestração que hospeda o fluxo: [`addon-admin.ts`](../../addon-admin.ts)
- Provedores concretos: criados por
  [`bootstrap/deferred-providers.ts`](../../../../bootstrap/deferred-providers.ts) e
  injetados pelo `wire.ts` da cli; nunca escolhidos neste diretório (REQ-GATE-11,
  ADR 0011, em `docs/adr/` na raiz do repositório).

Este diretório é o piloto da convenção de diretórios de fluxo; a verificação
`flow-navigation` de `pnpm run boundaries` exige `install.flow.ts`, `install.flow.mmd`, este README
e links válidos para os testes (REQ-GATE-12). Os demais fluxos de `application/`
mantêm a estrutura atual.

## Rastreabilidade

| Requisito | Código | Evidência |
| :--- | :--- | :--- |
| `REQ-INST-02` | `install.flow.ts`, `prepare.flow.ts` | [install.flow.test.ts](./install.flow.test.ts), [prepare-commit.flow.int.test.ts](../../prepare-commit.flow.int.test.ts) |
| `REQ-INST-07` | `install.flow.ts`, `commit.flow.ts` | [install.flow.test.ts](./install.flow.test.ts), [prepare-commit.flow.int.test.ts](../../prepare-commit.flow.int.test.ts), [consentimento.feature](../../../../../../../acceptance/features/consentimento.feature) |
| `REQ-INST-12` | `install.flow.ts`, `prepare.flow.ts` | [operacoes-concorrentes.feature](../../../../../../../acceptance/features/operacoes-concorrentes.feature) |
| `REQ-MOD-05` | `install.flow.ts`, `addon-admin.ts`, `prepared-handles.ts` | [module-writes.int.test.ts](../../../admin-reads/module-writes.int.test.ts), [conformance.pbt.test.ts](../../../../../test/model/conformance.pbt.test.ts) |
| `REQ-MOD-06` | `prepared-handles.ts`, `abort-prepared.ts` | [module-writes.int.test.ts](../../../admin-reads/module-writes.int.test.ts), [prepared-handle.test.ts](../../../../domain/install/prepared-handle.test.ts), [conformance.pbt.test.ts](../../../../../test/model/conformance.pbt.test.ts) |
| `REQ-GATE-11` | `bootstrap/deferred-providers.ts`, `scripts/boundaries.ts` | [deferred-providers.test.ts](../../../../bootstrap/deferred-providers.test.ts), [composition.gate.test.ts](../../../../../../../test/gates/composition.gate.test.ts), [module-load.gate.test.ts](../../../../../../cli/test/module-load.gate.test.ts) |
| `REQ-GATE-12` | `scripts/boundaries.ts` | [navigation.gate.test.ts](../../../../../../../test/gates/navigation.gate.test.ts) |
