# language: pt
Funcionalidade: Remoção e restauração de addons
  Como usuário da CLI
  Quero remover addons preservando sua seção em config.yaml e restaurar gerações anteriores

  @REQ-INST-10
  Cenário: Remover pacote inexistente falha com ADDON_NOT_INSTALLED
    Dado um diretório da CLI vazio
    Quando executo "addon uninstall @modular-cli/nao-existe --json"
    Então o código de saída é 4
    E o JSON tem "error.code" igual a "\"ADDON_NOT_INSTALLED\""

  @REQ-INST-10
  Cenário: Remover addon remove estado e segredos mas mantém config.yaml
    Dado um diretório da CLI vazio
    E o arquivo "config.yaml" do diretório da CLI com o conteúdo:
      """
      skills:
        tema: claro
      """
    E o arquivo "state/secrets.json" do diretório da CLI com o conteúdo:
      """
      {"schemaVersion":1,"addons":{"skills":{"token":"segredo"},"outro":{"k":"v"}}}
      """
    Quando executo "addon install @modular-cli/addon-skills@dev --json"
    Então o código de saída é 0
    Quando executo "addon uninstall @modular-cli/addon-skills --json"
    Então o código de saída é 0
    E o arquivo "config.yaml" do diretório da CLI contém "tema: claro"
    E o arquivo "state/secrets.json" do diretório da CLI não contém "segredo"
    E o arquivo "state/secrets.json" do diretório da CLI contém "outro"

  @REQ-INST-11
  Cenário: Rollback sem geração anterior falha com NO_ROLLBACK_AVAILABLE
    Dado um diretório da CLI vazio
    Quando executo "addon rollback --json"
    Então o código de saída é 4
    E o JSON tem "error.code" igual a "\"NO_ROLLBACK_AVAILABLE\""

  @REQ-INST-11
  Cenário: Rollback restaura a geração anterior após uma remoção
    Dado um diretório da CLI vazio
    Quando executo "addon install @modular-cli/addon-skills@dev --json"
    Então o código de saída é 0
    Quando executo "addon uninstall @modular-cli/addon-skills --json"
    Então o código de saída é 0
    Quando executo "addon rollback --json"
    Então o código de saída é 0
    Quando executo "list skill --json"
    Então o código de saída é 0
    E o stdout contém "fcis-review"
