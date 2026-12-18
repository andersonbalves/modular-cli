# language: pt
Funcionalidade: Diagnóstico somente leitura
  Para investigar um problema sem piorá-lo
  Como pessoa operadora
  Quero ver a saúde da CLI e os comandos disponíveis sem executar addons nem alterar arquivos

  @REQ-DIAG-01
  Cenário: Um diretório inexistente continua inexistente
    Dado um diretório da CLI inexistente
    Quando executo "self doctor"
    Então o código de saída é 0
    E o stdout contém "O diretório da CLI ainda não existe."
    E o stdout contém "O diagnóstico não acessa a rede."
    E o diretório da CLI continua inexistente

  @REQ-DIAG-01
  Cenário: Um diretório danificado é relatado sem ser reparado
    Dado um diretório da CLI com os addons de fixture instalados
    E o arquivo "addons/manifest-cache.json" do diretório da CLI com o conteúdo:
      """
      {
      """
    E o arquivo "locks/addons.journal" do diretório da CLI com o conteúdo:
      """
      {"schemaVersion":1,"operation":"install","kind":"staged","targetGeneration":2,"desiredState":{},"desiredCache":{"schemaVersion":1,"cliVersion":"0.1.0","entries":{}},"removeSecrets":[]}
      """
    E um retrato do diretório da CLI
    Quando executo "self doctor --json"
    Então o código de saída é 0
    E o JSON tem "schemaVersion" igual a "1"
    E o JSON tem "data.checks.5.code" igual a "\"CACHE_CORRUPT\""
    E o JSON tem "data.checks.8.code" igual a "\"JOURNAL_PENDING\""
    E o diretório da CLI continua igual ao retrato

  @REQ-DIAG-01
  Cenário: O registry é mostrado sem credenciais
    Dado um diretório da CLI vazio
    E a variável de ambiente "npm_config_registry" com o valor "http://ana:senha-canario@registry.exemplo.test/"
    Quando executo "self doctor"
    Então o código de saída é 0
    E o stdout contém "registry.exemplo.test"
    E o stdout não contém "senha-canario"

  @REQ-DIAG-02
  Cenário: Um addon chamado doctor convive com self doctor
    Dado um diretório da CLI vazio
    E o arquivo "addons/current" do diretório da CLI com o conteúdo:
      """
      1
      """
    E o arquivo "addons/generations/1/package.json" do diretório da CLI com o conteúdo:
      """
      {"dependencies":{"addon-doctor":"1.0.0"}}
      """
    E o arquivo "addons/generations/1/package-lock.json" do diretório da CLI com o conteúdo:
      """
      {"packages":{"node_modules/addon-doctor":{"version":"1.0.0"}}}
      """
    E o arquivo "addons/manifest-cache.json" do diretório da CLI com o conteúdo:
      """
      {"schemaVersion":1,"cliVersion":"0.1.0","entries":{"addon-doctor":{"key":{"version":"1.0.0"},"status":"valid","manifest":{"id":"doctor","apiVersion":1,"description":"Addon","commands":[{"path":["doctor","run"],"summary":"Examina o paciente","args":[],"options":[]}],"permissions":{},"configFields":[]}}}}
      """
    E um retrato do diretório da CLI
    Quando executo "self commands"
    Então o código de saída é 0
    E o stdout contém "doctor run"
    E o stdout contém "self doctor"
    Quando executo "self describe doctor run"
    Então o código de saída é 0
    E o stdout contém "Examina o paciente"
    E o stdout contém "Efeitos"
    E o stdout contém "desconhecido"
    E o diretório da CLI continua igual ao retrato

  @REQ-DIAG-02
  Cenário: Sem cache o catálogo é parcial e não é reconstruído
    Dado um diretório da CLI com os addons de fixture instalados
    Quando executo "self commands --json"
    Então o código de saída é 0
    E o JSON tem "data.catalogVersion" igual a "1"
    E o JSON tem "data.partial" igual a "true"
    E o stdout contém "CACHE_UNAVAILABLE"
    E o stdout contém "ADDON_METADATA_STALE"
    E o arquivo "addons/manifest-cache.json" não existe na CLI

  @REQ-DIAG-02
  Cenário: Depois de um comando comum o catálogo inclui os addons
    Dado um diretório da CLI com os addons de fixture instalados
    Quando executo "valid hello"
    E executo "self describe valid hello --json"
    Então o código de saída é 0
    E o JSON tem "data.command.origin.addonId" igual a "\"valid\""
    E o JSON tem "data.command.effects" igual a "\"unknown\""

  @REQ-DIAG-02
  Cenário: Um comando desconhecido sai com 4
    Dado um diretório da CLI com os addons de fixture instalados
    Quando executo "self describe nao existe --json"
    Então o código de saída é 4
    E o JSON tem "error.category" igual a "\"NOT_FOUND\""
    E o JSON tem "error.code" igual a "\"COMMAND_NOT_FOUND\""
    E o JSON tem "error.source" igual a "\"host\""

  @REQ-DIAG-02
  Cenário: Um addon desabilitado não é descrito
    Dado um diretório da CLI com os addons de fixture instalados
    Quando executo "valid hello"
    E executo "self describe valid hello"
    Então o código de saída é 0
    Quando executo "addon disable @modular-cli/fixture-valid"
    Então o código de saída é 0
    Quando executo "self describe valid hello"
    Então o código de saída é 4
    E o stderr contém "Comando não encontrado."
