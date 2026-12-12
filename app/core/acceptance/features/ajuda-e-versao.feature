# language: pt
Funcionalidade: Ajuda e versão
  Para conhecer a CLI sem carregar nada além do necessário
  Como pessoa usuária
  Quero ver a versão e a ajuda em português

  Contexto:
    Dado um diretório da CLI com os addons de fixture instalados

  @REQ-CMD-03
  Cenário: A versão da CLI
    Quando executo "--version"
    Então o código de saída é 0
    E o stdout contém "0.1.0"

  @REQ-CMD-01 @REQ-CMD-03
  Cenário: A ajuda está em português e lista os comandos dos addons instalados
    Quando executo "--help"
    Então o código de saída é 0
    E o stdout contém "Uso:"
    E o stdout contém "Comandos:"
    E o stdout contém "valid"
    E o stdout contém "envy"
    E o stdout não contém "Usage:"

  @REQ-CMD-03
  Cenário: A ajuda de um comando mostra a origem do addon
    Quando executo "valid hello --help"
    Então o código de saída é 0
    E o stdout contém "Diz olá"
    E o stdout contém "Origem: valid [official via registry]"

  @REQ-CMD-03
  Cenário: A ajuda de um addon da comunidade mostra a origem
    Quando executo "throws lanca --help"
    Então o stdout contém "Origem: throws [community via registry]"

  @REQ-CMD-04
  Cenário: Sem argumentos e em CI a ajuda da raiz é impressa
    Dado a variável de ambiente "CI" com o valor "true"
    Quando executo "" sem argumentos
    Então o código de saída é 0
    E o stdout contém "Comandos:"

  @REQ-CMD-04
  Cenário: Um grupo sem comando próprio imprime a ajuda do grupo fora do terminal
    Quando executo "valid"
    Então o código de saída é 0
    E o stdout contém "hello"
    E o stdout contém "tabela"

  @REQ-CMD-02
  Cenário: Flags globais antes e depois do comando
    Quando executo "--json valid hello Ana --verbose"
    Então o código de saída é 0
    E o JSON tem "data.nome" igual a "\"Ana\""
