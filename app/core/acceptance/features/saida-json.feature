# language: pt
Funcionalidade: Saída JSON
  Para automatizar a CLI
  Como script ou agente
  Quero um único documento JSON em stdout

  Contexto:
    Dado um diretório da CLI com os addons de fixture instalados

  @REQ-CMD-07 @REQ-ERR-08
  Cenário: Envelope de sucesso
    Quando executo "valid hello Ana --json"
    Então o código de saída é 0
    E o stdout é um único documento JSON
    E o JSON tem "schemaVersion" igual a "1"
    E o JSON tem "ok" igual a "true"
    E o JSON tem "data.nome" igual a "\"Ana\""
    E o JSON tem "message" igual a "\"Olá, Ana!\""

  @REQ-CMD-07 @REQ-ERR-08
  Cenário: Envelope de falha com a origem do addon
    Quando executo "valid falha --json"
    Então o código de saída é 4
    E o JSON tem "ok" igual a "false"
    E o JSON tem "error.category" igual a "\"NOT_FOUND\""
    E o JSON tem "error.code" igual a "\"SKILL_NOT_FOUND\""
    E o JSON tem "error.source" igual a "\"valid\""
    E o JSON tem "error.hint" igual a "\"Use valid hello.\""

  @REQ-CMD-07
  Cenário: Erro de uso também é um envelope, vindo do host
    Quando executo "valid hello --json --desconhecida"
    Então o código de saída é 2
    E o stdout é um único documento JSON
    E o JSON tem "ok" igual a "false"
    E o JSON tem "error.category" igual a "\"VALIDATION\""
    E o JSON tem "error.source" igual a "\"host\""

  @REQ-CMD-07
  Cenário: Avisos de descoberta ficam no stderr e o stdout continua um único documento
    Dado um diretório da CLI com os addons de fixture instalados
    E o arquivo "config.yaml" do diretório da CLI com o conteúdo:
      """
      cli:
        theme: 42
      """
    Quando executo "valid hello --json"
    Então o código de saída é 0
    E o stdout é um único documento JSON
    E o stderr contém "cli.theme"

  @REQ-ERR-09
  Cenário: O envelope nunca expõe causa nem pilha
    Quando executo "throws lanca --json"
    Então o código de saída é 1
    E o stdout é um único documento JSON
    E o JSON tem "error.code" igual a "\"UNEXPECTED_FAILURE\""
    E o JSON não tem "error.cause"
    E o JSON não tem "error.recoverable"
    E o stdout não contém "segredo interno"
    E o stdout não contém "    at "

  @REQ-CMD-06
  Cenário: Saída humana com mensagem e tabela
    Quando executo "valid tabela"
    Então o código de saída é 0
    E o stdout contém "ID"
    E o stdout contém "alfa"
    E o stdout contém "beta"

  @REQ-CMD-06
  Cenário: Saída humana de uma falha vai para o stderr
    Quando executo "valid falha"
    Então o código de saída é 4
    E o stdout está vazio
    E o stderr contém "✖ [NOT_FOUND] Skill não encontrada."
    E o stderr contém "Use valid hello."
