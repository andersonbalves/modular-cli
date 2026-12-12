# language: pt
Funcionalidade: Instalação de addons
  Como usuário da CLI
  Quero instalar addons a partir do registry com validação e transação em estágios
  Para adicionar comandos com segurança

  @REQ-INST-01
  Cenário: Rejeita diretório local como especificação de instalação
    Dado um diretório da CLI vazio
    Quando executo "addon install ./meu-addon --json"
    Então o código de saída é 2
    E o stdout é um único documento JSON
    E o JSON tem "error.code" igual a "\"INVALID_INSTALL_SPEC\""

  @REQ-INST-08
  Cenário: Instala addon oficial @modular-cli/addon-skills do registry e expõe seus comandos
    Dado um diretório da CLI vazio
    Quando executo "addon install @modular-cli/addon-skills@dev --json"
    Então o código de saída é 0
    E o stdout é um único documento JSON
    E o JSON tem "data.packageName" igual a "\"@modular-cli/addon-skills\""
    E o JSON tem "data.trustTier" igual a "\"official\""
    Quando executo "list skill --json"
    Então o código de saída é 0
    E o stdout contém "fcis-review"

  @REQ-INST-13
  Cenário: Registry inacessível falha com REGISTRY_UNAVAILABLE sem alterar o addon home
    Dado um diretório da CLI vazio
    Quando executo "addon install @modular-cli/addon-skills@dev --registry http://127.0.0.1:1 --json"
    Então o código de saída é 6
    E o stdout é um único documento JSON
    E o JSON tem "error.code" igual a "\"REGISTRY_UNAVAILABLE\""
    E o arquivo "addons/current" do diretório da CLI não existe
