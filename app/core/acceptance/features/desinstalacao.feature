# language: pt
Funcionalidade: Desinstalação da CLI
  Para remover a CLI sem perder dados sem querer
  Como pessoa usuária
  Quero confirmar a remoção e escolher se os dados ficam

  Contexto:
    Dado uma instalação global da CLI publicada no registro local
    E executo a CLI instalada com "--version"
    E o arquivo "config.yaml" da CLI com o conteúdo "cli: {}"

  @REQ-INSTL-05
  Cenário: Sem --yes a desinstalação pede confirmação e nada é removido
    Quando executo a CLI instalada com "self uninstall"
    Então o código de saída é 2
    E o stderr contém "Confirme com --yes."
    E o arquivo "versions/current" existe na CLI

  @REQ-INSTL-05
  Cenário: Desinstalar com --yes remove a instalação e mantém os dados do usuário
    Quando executo a CLI instalada com "self uninstall --yes"
    Então o código de saída é 0
    E o arquivo "versions" não existe na CLI
    E o arquivo "bin/modular-cli" não existe na CLI
    E o arquivo "runtime" não existe na CLI
    E o arquivo "config.yaml" da CLI contém "cli: {}"

  @REQ-INSTL-05
  Cenário: Desinstalar com --purge remove também os dados do usuário
    Quando executo a CLI instalada com "self uninstall --yes --purge"
    Então o código de saída é 0
    E o arquivo "config.yaml" não existe na CLI
