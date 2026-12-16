# language: pt
Funcionalidade: Sessão em addons

  Contexto:
    Dado um diretório da CLI vazio
    E o arquivo "config.yaml" do diretório da CLI com o conteúdo:
      """
      devin:
        baseUrl: http://localhost:58086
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

  @REQ-AUTH-05 @REQ-EXEC-05
  Cenário: Logout remove a sessão disponível ao addon
    Quando executo "login --json"
    Então o código de saída é 0
    Quando executo "logout --json"
    Então o código de saída é 0
    Quando executo "devin sessions list --json"
    Então o código de saída é 3
    E o JSON tem "error.code" igual a "\"NO_SESSION\""

  @REQ-AUTH-06
  Cenário: Token expirado é renovado ao consultar o addon
    Quando executo "login --json"
    Então o código de saída é 0
    Dado que o token de acesso armazenado está expirado
    Quando executo "devin sessions list --json"
    Então o código de saída é 0
    E o stdout contém "sess-1"
    E o token de acesso armazenado não está expirado

  @REQ-AUTH-06
  Cenário: Renovação rejeitada remove a sessão
    Quando executo "login --json"
    Então o código de saída é 0
    Dado que o token de acesso armazenado está expirado
    E o token de renovação armazenado é inválido
    Quando executo "devin sessions list --json"
    Então o código de saída é 3
    E o JSON tem "error.code" igual a "\"SESSION_EXPIRED\""
    E o arquivo "auth/tokens.json" do diretório da CLI não existe

  @REQ-AUTH-06
  Cenário: Processos concorrentes usam a sessão renovada
    Quando executo "login --json"
    Então o código de saída é 0
    Dado que o token de acesso armazenado está expirado
    Quando executo "devin sessions list --json" concorrentemente duas vezes
    Então ambas as execuções concorrentes têm código 0 e contêm "sess-1"
    E o token de acesso armazenado não está expirado
