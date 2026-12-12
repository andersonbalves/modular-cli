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
    E o stdout contém "login"
