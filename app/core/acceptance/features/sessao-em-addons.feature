# language: pt
Funcionalidade: Sessão em addons

  Contexto:
    Dado um diretório da CLI vazio
    E o arquivo "config.yaml" do diretório da CLI com o conteúdo:
      """
      devin:
        baseUrl: http://localhost:8086
      """
    Quando executo "addon install @modular-cli/addon-devin@dev --json"
    Então o código de saída é 0

  @REQ-EXEC-05
  Cenário: Addon precisa de sessão e recebe sessões após login
    Quando executo "devin sessions list --json"
    Então o código de saída é 3
    E o JSON tem "error.code" igual a "\"NO_SESSION\""
    Quando executo "login --json"
    Então o código de saída é 0
    Quando executo "devin sessions list --verbose --json"
    Então o código de saída é 0
    E o stdout contém "sess-1"
    E os tokens armazenados não aparecem na saída

  @REQ-EXEC-05
  Cenário: Host fora da audiência é bloqueado
    Dado o arquivo "config.yaml" do diretório da CLI com o conteúdo:
      """
      devin:
        baseUrl: https://example.org
      """
    Quando executo "login --json"
    Então o código de saída é 0
    Quando executo "devin sessions list --json"
    Então o código de saída é 3
    E o JSON tem "error.code" igual a "\"HOST_NOT_ALLOWED\""
