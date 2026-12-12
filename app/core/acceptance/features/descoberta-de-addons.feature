# language: pt
Funcionalidade: Descoberta de addons
  Para ter os comandos dos addons instalados sem custo de carga
  Como pessoa usuária
  Quero que um addon quebrado não derrube os outros

  @REQ-DISC-05 @REQ-ADDON-03
  Cenário: Um addon de uma versão futura da API é ignorado com aviso
    Dado um diretório da CLI com os addons de fixture instalados
    Quando executo "valid hello"
    Então o código de saída é 0
    E o stderr contém "UNSUPPORTED_API_VERSION"
    E o stderr contém "@modular-cli/fixture-future"
    E o stdout contém "Olá, mundo!"

  @REQ-DISC-05 @REQ-ADDON-03
  Cenário: Os comandos de um addon ignorado não aparecem na ajuda
    Dado um diretório da CLI com os addons de fixture instalados
    Quando executo "--help"
    Então o stdout não contém "future"

  @REQ-DISC-01
  Cenário: Um diretório da CLI sem addons ainda mostra a ajuda
    Dado um diretório da CLI vazio
    Quando executo "--help"
    Então o código de saída é 0
    E o stdout contém "Comandos:"
    E o stdout não contém "valid"

  @REQ-DISC-07
  Cenário: Um addon instalado à mão recebe trust de comunidade
    Dado um diretório da CLI com os addons de fixture instalados
    Quando executo "throws lanca --help"
    Então o código de saída é 0
    E o stdout contém "[community"

  @REQ-DISC-06
  Cenário: Um caminho que sumiu do manifesto falha e invalida a entrada do cache
    Dado um diretório da CLI com os addons de fixture instalados
    E o cache de manifestos já foi construído
    E o cache de manifestos anuncia "valid fantasma" no lugar de "valid hello"
    Quando executo "valid fantasma"
    Então o código de saída é 1
    E o stderr contém "✖ [INTERNAL]"
    E o stderr contém "@modular-cli/fixture-valid"
    Quando executo "valid hello"
    Então o código de saída é 0
    E o stdout contém "Olá, mundo!"
