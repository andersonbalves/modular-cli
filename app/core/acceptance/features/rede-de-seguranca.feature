# language: pt
Funcionalidade: Rede de segurança
  Para que um addon com defeito nunca derrube a CLI nem vaze detalhes
  Como pessoa usuária
  Quero uma falha inesperada clara e contida

  Contexto:
    Dado um diretório da CLI com os addons de fixture instalados

  @REQ-EXEC-06
  Cenário: Um handler que lança uma exceção
    Quando executo "throws lanca"
    Então o código de saída é 1
    E o stdout está vazio
    E o stderr contém "✖ [INTERNAL] Erro inesperado em throws."
    E o stderr não contém "segredo interno"
    E o stderr não contém "/home/alguem"

  @REQ-EXEC-06
  Cenário: Um handler que rejeita a promessa
    Quando executo "throws rejeita --json"
    Então o código de saída é 1
    E o JSON tem "error.code" igual a "\"UNEXPECTED_FAILURE\""
    E o JSON tem "error.source" igual a "\"throws\""
    E o stdout não contém "falha assíncrona secreta"

  @REQ-EXEC-06
  Cenário: Um handler que devolve um erro que não é um CliError
    Quando executo "throws boom --json"
    Então o código de saída é 1
    E o JSON tem "error.code" igual a "\"UNEXPECTED_FAILURE\""

  @REQ-EXEC-07
  Cenário: A CLI continua funcionando depois de um addon quebrado
    Quando executo "throws lanca"
    E executo "valid hello"
    Então o código de saída é 0
    E o stdout contém "Olá, mundo!"
