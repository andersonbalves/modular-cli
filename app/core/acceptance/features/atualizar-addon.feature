# language: pt
Funcionalidade: Atualização de addons
  Como usuário da CLI
  Quero atualizar um ou todos os addons instalados do registry em uma única transação atômica
  Para manter meus addons atualizados sem quebrar a CLI

  @REQ-INST-09
  Cenário: Informa quando não há atualizações disponíveis sem alterar a geração ativa
    Dado um diretório da CLI vazio
    Quando executo "addon install @modular-cli/addon-skills@dev --json"
    Então o código de saída é 0
    Quando executo "addon update --json"
    Então o código de saída é 0
    E o stdout é um único documento JSON
    E o stdout contém "Nenhuma atualização disponível."
