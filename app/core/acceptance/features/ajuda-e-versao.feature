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
