# Atualização da CLI

Fluxo planejado para preparar e validar uma versão antes de substituir o
ponteiro. A retenção mantém versões com processos em execução até uma limpeza
posterior. O diagrama e a tabela devem ser reconciliados com o código e os
testes antes da conclusão da tarefa de implementação.

| Requisito | Evidência a adicionar |
|---|---|
| REQ-UPD-01 | Atualização, versão atual e falha de validação |
| REQ-UPD-02 | Interrupção, concorrência e processo ativo em duas atualizações |
| REQ-UPD-04 | Retenção e coleta após liberação de leases |
| REQ-UPD-06 | Registry indisponível e versão desconhecida |

Especificação: `openspec/changes/runtime-distribution/specs/self-update/spec.md`.
