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
