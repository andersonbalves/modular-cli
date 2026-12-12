# language: pt
Funcionalidade: Cache de manifestos
  Para que a ajuda e o início não dependam do número de addons
  Como pessoa usuária
  Quero que a CLI guarde só dados dos manifestos

  Contexto:
    Dado um diretório da CLI com os addons de fixture instalados

  @REQ-DISC-02
  Cenário: A primeira execução grava o cache sem funções
    Quando executo "valid hello"
    Então o código de saída é 0
    E o arquivo "addons/manifest-cache.json" do diretório da CLI existe
    E o arquivo "addons/manifest-cache.json" do diretório da CLI é um JSON válido
    E o arquivo "addons/manifest-cache.json" do diretório da CLI contém "@modular-cli/fixture-valid"
    E o arquivo "addons/manifest-cache.json" do diretório da CLI não contém "loadHeadless"
    E o arquivo "addons/manifest-cache.json" do diretório da CLI não contém "resolveMode"

  @REQ-DISC-04
  Cenário: Um cache truncado é reconstruído com um aviso
    Dado o arquivo "addons/manifest-cache.json" do diretório da CLI com o conteúdo:
      """
      {"schemaVersion":1,"entr
      """
    Quando executo "valid hello"
    Então o código de saída é 0
    E o stderr contém "manifest-cache.json"
    E o stdout contém "Olá, mundo!"
    E o arquivo "addons/manifest-cache.json" do diretório da CLI é um JSON válido
    E o arquivo "addons/manifest-cache.json" do diretório da CLI contém "@modular-cli/fixture-valid"

  @REQ-DISC-03
  Cenário: Um cache gravado por outra versão da CLI é reconstruído
    Dado o cache de manifestos já foi construído
    E o cache de manifestos foi gravado por outra versão da CLI
    Quando executo "valid hello"
    Então o código de saída é 0
    E o stdout contém "Olá, mundo!"
    E o arquivo "addons/manifest-cache.json" do diretório da CLI não contém "0.0.1"

  @REQ-DISC-04
  Cenário: A reconstrução forçada por variável de ambiente
    Dado a variável de ambiente "MODULAR_CLI_REBUILD_CACHE" com o valor "1"
    Quando executo "valid hello"
    Então o código de saída é 0
    E o arquivo "addons/manifest-cache.json" do diretório da CLI contém "@modular-cli/fixture-envy"
