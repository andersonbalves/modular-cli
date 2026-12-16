# language: pt
Funcionalidade: Primeira execução da CLI instalada pelo npm
  Para usar a CLI logo após instalá-la com npm
  Como pessoa usuária em Linux
  Quero que a primeira execução prepare a instalação sozinha

  @REQ-INSTL-01
  Cenário: A primeira execução cria a instalação e imprime a versão
    Dado uma instalação global da CLI publicada no registro local
    Quando executo a CLI instalada com "--version"
    Então o código de saída é 0
    E o stdout contém "0.1.0-dev."
    E o arquivo "versions/current" existe na CLI
    E o arquivo "bin/modular-cli" existe na CLI
    E o arquivo "runtime/26.15.0/bin/node" existe na CLI

  @REQ-INSTL-02
  Cenário: Execuções seguintes usam a versão ativa sem refazer a instalação
    Dado uma instalação global da CLI publicada no registro local
    Quando executo a CLI instalada com "--version"
    E registro a versão ativa da CLI
    E executo a CLI instalada com "--version"
    Então o código de saída é 0
    E a versão ativa da CLI continua sendo a registrada

  @REQ-INSTL-04
  Cenário: Sem TTY nenhum perfil é alterado e as instruções vão para o stderr
    Dado uma instalação global da CLI publicada no registro local
    Quando executo a CLI instalada com "--version"
    Então o código de saída é 0
    E o stderr contém "Adicione a CLI ao PATH"
