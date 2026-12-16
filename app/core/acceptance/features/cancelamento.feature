# language: pt
Funcionalidade: Cancelamento
  Para interromper um comando demorado com segurança
  Como pessoa usuária
  Quero que Ctrl+C cancele sem mostrar sucesso

  Contexto:
    Dado um diretório da CLI com os addons de fixture instalados

  @REQ-CMD-09
  Cenário: O primeiro SIGINT cancela o comando
    Quando executo "valid espera --verbose" e envio SIGINT quando o stderr contiver "pronto"
    Então o código de saída é 130
    E o stdout está vazio
    E o stderr contém "✖ [CANCELLED]"
    E o stderr não contém "SUCESSO TARDIO"

  @REQ-CMD-09
  Cenário: O cancelamento em JSON é um envelope de falha
    Quando executo "valid espera --verbose --json" e envio SIGINT quando o stderr contiver "pronto"
    Então o código de saída é 130
    E o stdout é um único documento JSON
    E o JSON tem "error.category" igual a "\"CANCELLED\""
    E o JSON tem "error.code" igual a "\"OPERATION_CANCELLED\""
    E o stdout não contém "SUCESSO TARDIO"

  @REQ-INST-14
  Cenário: Ctrl+C durante o download não confirma nada e libera o lock
    Quando executo "addon install @modular-cli/addon-skills@dev --json" e envio SIGINT durante o download
    Então o código de saída é 130
    E o JSON tem "error.code" igual a "\"OPERATION_CANCELLED\""
    E o arquivo "addons/current" da CLI contém "1"
    E não há geração de addons em preparação
    Quando executo "addon install @modular-cli/addon-skills@dev --json"
    Então o código de saída é 0
