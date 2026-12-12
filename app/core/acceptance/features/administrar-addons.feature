# language: pt
Funcionalidade: Administração de addons
  Como usuário da CLI
  Quero listar, habilitar, desabilitar e revisar permissões de addons

  @REQ-ADM-01
  Cenário: Listar addons em home vazio exibe módulos e sai com 0
    Dado um diretório da CLI vazio
    Quando executo "addon list --json"
    Então o código de saída é 0
    E o stdout é um único documento JSON
    E o stdout contém "@modular-cli/addon-manager"
    E o stdout contém "@modular-cli/config-manager"

  @REQ-ADM-02
  Cenário: Não é permitido desabilitar um módulo da CLI
    Dado um diretório da CLI vazio
    Quando executo "addon disable @modular-cli/addon-manager --json"
    Então o código de saída é 5
    E o JSON tem "error.code" igual a "\"MODULE_CANNOT_BE_DISABLED\""

  @REQ-ADM-02
  Cenário: Desabilitar e reabilitar um addon instalado
    Dado um diretório da CLI vazio
    Quando executo "addon install @modular-cli/addon-skills@dev --json"
    Então o código de saída é 0
    Quando executo "addon disable @modular-cli/addon-skills --json"
    Então o código de saída é 0
    Quando executo "list skill --json"
    Então o código de saída é 2
    Quando executo "addon enable @modular-cli/addon-skills --json"
    Então o código de saída é 0
    Quando executo "list skill --json"
    Então o código de saída é 0

  @REQ-ADM-03
  Cenário: Recusa conceder variável não declarada a addon da comunidade
    Dado um diretório da CLI vazio
    Quando executo "addon install @modular-cli/fixture-postinstall --trust --json"
    Então o código de saída é 0
    Quando executo "addon permissions @modular-cli/fixture-postinstall --grant-env HOME --json"
    Então o código de saída é 2
    E o JSON tem "error.code" igual a "\"PERMISSION_NOT_GRANTABLE\""
