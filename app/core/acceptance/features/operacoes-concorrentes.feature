# language: pt
Funcionalidade: Operações concorrentes no addon home
  Como usuário da CLI
  Quero que apenas um escritor altere o addon home por vez
  Para evitar corrupção de estado ou gerações parciais

  @REQ-INST-12
  Cenário: Duas instalações concorrentes serializam pelo lock de addons
    Dado um diretório da CLI vazio
    Quando executo "addon install @modular-cli/addon-skills@dev --json" concorrentemente duas vezes
    Então uma execução concorrente termina com código 0 e a outra com código 5 e erro "OPERATION_IN_PROGRESS"
