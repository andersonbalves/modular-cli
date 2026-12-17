# Atualização da CLI

Fluxo de `self update`. Prepara e valida a nova versão em um diretório temporário
antes de substituir o ponteiro `versions/current`. Um download interrompido deixa
o ponteiro intacto, e a próxima atualização remove o estágio órfão. Versões com
lease de um comando em execução são mantidas pela retenção até o lease ser liberado.

Diagrama: [self-update.flow.mmd](./self-update.flow.mmd).

Evidências em `self-update.flow.test.ts`:

| Requisito | Evidência |
|---|---|
| REQ-UPD-01 | Instala, valida e só então troca o ponteiro; falha de validação limpa o estágio; versão já instalada é reutilizada sem ser apagada |
| REQ-UPD-02 | Lock ocupado retorna `OPERATION_IN_PROGRESS`; estágio órfão de download interrompido é removido na atualização seguinte |
| REQ-UPD-04 | Versão com lease de comando em execução sobrevive a duas atualizações e é coletada após a liberação |
| REQ-UPD-06 | Registry indisponível e versão inexistente não alteram o ponteiro |

Pendente para a tarefa 4.2: a integração com fixtures publicadas no Verdaccio
(atualização real, versão atual, processo morto durante o download de verdade).

Especificação: `openspec/changes/runtime-distribution/specs/self-update/spec.md`.
