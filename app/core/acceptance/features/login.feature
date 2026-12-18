# language: pt
Funcionalidade: Autenticação do usuário

  @REQ-AUTH-01 @REQ-AUTH-03 @REQ-AUTH-04
  Cenário: Login e status preservam o segredo dos tokens
    Dado um diretório da CLI vazio
    Quando executo "login --verbose --json"
    Então o código de saída é 0
    E o JSON tem "data.userName" igual a "\"Test User\""
    E o arquivo de tokens tem permissão 0600
    E os tokens armazenados não aparecem na saída
    Quando executo "auth status --verbose --json"
    Então o código de saída é 0
    E o JSON tem "data.authenticated" igual a "true"
    E os tokens armazenados não aparecem na saída

  @REQ-AUTH-04
  Cenário: Status sem sessão
    Dado um diretório da CLI vazio
    Quando executo "auth status --json"
    Então o código de saída é 0
    E o JSON tem "data.authenticated" igual a "false"
    Quando executo "auth status"
    Então o código de saída é 0
    E o stdout contém "Nenhuma sessão ativa"
    E o stdout contém "modular-cli login"

  @REQ-AUTH-01
  Cenário: Estado incorreto é rejeitado
    Dado um diretório da CLI vazio
    E um provedor de identidade de teste com comportamento "estado incorreto"
    Quando executo "login --json"
    Então o código de saída é 3
    E o JSON tem "error.code" igual a "\"LOGIN_FAILED\""
    E o arquivo "auth/tokens.json" do diretório da CLI não existe

  @REQ-AUTH-01
  Cenário: Provedor de identidade indisponível
    Dado um diretório da CLI vazio
    E a variável de ambiente "ACCEPTANCE_IDENTITY_ISSUER" com o valor "http://127.0.0.1:1"
    Quando executo "login --json"
    Então o código de saída é 6
    E o JSON tem "error.code" igual a "\"IDENTITY_PROVIDER_UNAVAILABLE\""

  @REQ-AUTH-02
  Cenário: Login expira sem retorno do navegador
    Dado um diretório da CLI vazio
    E um provedor de identidade de teste com comportamento "sem retorno"
    Quando executo "login --json"
    Então o código de saída é 3
    E o JSON tem "error.code" igual a "\"LOGIN_TIMEOUT\""
    E o arquivo "auth/tokens.json" do diretório da CLI não existe
