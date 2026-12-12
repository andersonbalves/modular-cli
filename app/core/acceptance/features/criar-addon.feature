# language: pt
Funcionalidade: Criação de projetos de addon
  Como autor de addons
  Quero gerar um projeto inicial pronto a partir da CLI

  @REQ-SCAF-02
  Cenário: Prefixo reservado é rejeitado sem criar arquivos
    Dado um diretório da CLI vazio
    Quando executo "init addon {cliHome}/novo-addon --id meu-addon --package @acme/meu-addon --prefix config --json"
    Então o código de saída é 2
    E o JSON tem "error.code" igual a "\"RESERVED_COMMAND_ROOT\""
    E o arquivo "novo-addon/package.json" do diretório da CLI não existe

  @REQ-SCAF-01 @REQ-SCAF-03
  Cenário: Gera um projeto válido e recusa sobrescrever diretório não vazio
    Dado um diretório da CLI vazio
    Quando executo "init addon {cliHome}/novo-addon --id meu-addon --package @acme/meu-addon --prefix meuaddon --json"
    Então o código de saída é 0
    E o arquivo "novo-addon/package.json" do diretório da CLI existe
    E o arquivo "novo-addon/src/index.ts" do diretório da CLI existe
    Quando executo "init addon {cliHome}/novo-addon --id meu-addon --package @acme/meu-addon --prefix meuaddon --json"
    Então o código de saída é 5
    E o JSON tem "error.code" igual a "\"TARGET_NOT_EMPTY\""
