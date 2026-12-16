# Inicialização

Fluxo planejado para a primeira execução e a delegação do launcher. A entrada do
launcher é um shell JavaScript sem dependências; o engine concentra as operações
reutilizáveis da instalação. O diagrama ainda é um plano e deve ser reconciliado
com a implementação antes da conclusão da tarefa 3.2.

| Requisito | Evidência a adicionar |
|---|---|
| REQ-INSTL-01 | Primeira execução, bootstrap interrompido e instalação com ignore-scripts |
| REQ-INSTL-02 | Delegação para a versão ativa e código de saída |
| REQ-INSTL-03 | Shim por plataforma e execução sem Node do sistema no PATH |
| REQ-INSTL-04 | Consentimento para PATH e instruções não interativas |
| REQ-RT-01 | Plataforma de runtime não suportada |

Especificação: `openspec/changes/runtime-distribution/specs/cli-installation/spec.md`.
