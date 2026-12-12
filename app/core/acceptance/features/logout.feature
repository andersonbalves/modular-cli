# language: pt
Funcionalidade: Encerramento da sessão

  @REQ-AUTH-05
  Cenário: Logout remove os tokens e o status fica sem sessão
    Dado um diretório da CLI vazio
    Quando executo "login --json"
    Então o código de saída é 0
    Quando executo "logout --json"
    Então o código de saída é 0
    E o arquivo "auth/tokens.json" do diretório da CLI não existe
    Quando executo "auth status --json"
    Então o JSON tem "data.authenticated" igual a "false"
    Quando executo "logout --json"
    Então o código de saída é 0
    E o stdout contém "Não havia sessão"
