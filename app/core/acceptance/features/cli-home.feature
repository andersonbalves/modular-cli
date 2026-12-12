# language: pt
Funcionalidade: Diretório da CLI
  Para que a CLI guarde seus arquivos num lugar previsível
  Como pessoa usuária
  Quero que a CLI se vire com um diretório novo ou com arquivos estragados

  @REQ-HOME-01 @REQ-HOME-02
  Cenário: A primeira execução cria os diretórios e não cria o config.yaml
    Dado um diretório da CLI vazio
    Quando executo "--help"
    Então o código de saída é 0
    E o arquivo "config.yaml" do diretório da CLI não existe
    E o arquivo "addons/manifest-cache.json" do diretório da CLI existe

  @REQ-HOME-01
  Cenário: Um diretório que não pode ser gravado é uma falha com o caminho
    Dado um diretório da CLI vazio
    E o diretório da CLI não é gravável
    Quando executo "--version"
    Então o código de saída é 1
    E o stderr contém "Não foi possível usar o diretório da CLI"

  @REQ-HOME-03
  Cenário: Um valor inválido no config.yaml vira aviso e o padrão é usado
    Dado um diretório da CLI com os addons de fixture instalados
    E o arquivo "config.yaml" do diretório da CLI com o conteúdo:
      """
      cli:
        theme: 42
      """
    Quando executo "valid hello"
    Então o código de saída é 0
    E o stderr contém "cli.theme"
    E o stdout contém "Olá, mundo!"

  @REQ-HOME-03
  Cenário: Um YAML inválido vira aviso e o comando roda
    Dado um diretório da CLI com os addons de fixture instalados
    E o arquivo "config.yaml" do diretório da CLI com o conteúdo:
      """
      cli: [unclosed
      """
    Quando executo "valid hello"
    Então o código de saída é 0
    E o stderr contém "config.yaml"
    E o stdout contém "Olá, mundo!"

  @REQ-HOME-04
  Cenário: Uma entrada inválida em state/addons.json é ignorada com aviso
    Dado um diretório da CLI com os addons de fixture instalados
    E o arquivo "state/addons.json" do diretório da CLI com o conteúdo:
      """
      {"schemaVersion":1,"addons":{"@modular-cli/fixture-valid":{"enabled":"yes"}}}
      """
    Quando executo "valid hello"
    Então o código de saída é 0
    E o stderr contém "@modular-cli/fixture-valid"

  @REQ-HOME-04
  Cenário: Um addon desativado em state/addons.json some da ajuda
    Dado um diretório da CLI com os addons de fixture instalados
    E o arquivo "state/addons.json" do diretório da CLI com o conteúdo:
      """
      {"schemaVersion":1,"addons":{"@modular-cli/fixture-valid":{"enabled":false,"origin":"registry","installedAt":"2026-12-11T00:00:00.000Z"}}}
      """
    Quando executo "--help"
    Então o stdout não contém "valid"
    E o stdout contém "envy"

  @REQ-HOME-05
  Cenário: Um secrets.json com permissão larga gera aviso
    Dado um diretório da CLI com os addons de fixture instalados
    E o arquivo "state/secrets.json" do diretório da CLI com o conteúdo:
      """
      {"schemaVersion":1,"addons":{}}
      """
    E o arquivo "state/secrets.json" do diretório da CLI com permissão "644"
    Quando executo "valid hello"
    Então o código de saída é 0
    E o stderr contém "secrets.json"
