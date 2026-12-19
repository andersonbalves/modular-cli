# language: pt
Funcionalidade: Gerenciamento de configuração
  Como usuário da CLI
  Quero consultar, alterar e redefinir configurações preservando comentários em config.yaml

  @REQ-CFG-01
  Cenário: Valor padrão retornado por config get
    Dado um diretório da CLI vazio
    Quando executo "config get cli.theme"
    Então o código de saída é 0
    E o stdout contém "dark"

  @REQ-CFG-02
  Cenário: config set preserva comentários em config.yaml e rejeita valores inválidos
    Dado um diretório da CLI vazio
    E o arquivo "config.yaml" do diretório da CLI com o conteúdo:
      """
      # meu comentario
      cli:
        theme: dark
      """
    Quando executo "config set cli.theme light --json"
    Então o código de saída é 0
    E o arquivo "config.yaml" do diretório da CLI contém "# meu comentario"
    E o arquivo "config.yaml" do diretório da CLI contém "theme: light"
    Quando executo "config set cli.telemetry.enabled talvez --json"
    Então o código de saída é 2
    E o JSON tem "error.code" igual a "\"INVALID_SETTING_VALUE\""

  @REQ-CFG-03
  Cenário: Chaves de política são rejeitadas por config set
    Dado um diretório da CLI vazio
    Quando executo "config set cli.trustedRegistries evil.example --json"
    Então o código de saída é 2
    E o JSON tem "error.code" igual a "\"UNKNOWN_SETTING\""

  @REQ-CFG-04
  Cenário: config addon grava campo declarado em config.yaml e rejeita chave não declarada
    Dado um diretório da CLI vazio
    Quando executo "addon install @modular-cli/fixture-sessoes --json"
    Então o código de saída é 0
    Quando executo "config addon sessoes set baseUrl https://api.devin.local --json"
    Então o código de saída é 0
    E o arquivo "config.yaml" do diretório da CLI contém "https://api.devin.local"
    Quando executo "config addon sessoes set desconhecido valor --json"
    Então o código de saída é 4
    E o JSON tem "error.code" igual a "\"UNKNOWN_SETTING\""

  @REQ-CFG-05
  Cenário: config reset exige --yes em modo headless e cria backup ao confirmar
    Dado um diretório da CLI vazio
    E o arquivo "config.yaml" do diretório da CLI com o conteúdo:
      """
      cli:
        theme: light
      """
    Quando executo "config reset --json"
    Então o código de saída é 2
    E o JSON tem "error.code" igual a "\"CONFIRMATION_REQUIRED\""
    Quando executo "config reset --yes --json"
    Então o código de saída é 0
    E o arquivo "config.yaml" do diretório da CLI não existe
