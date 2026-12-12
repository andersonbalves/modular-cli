# language: pt
Funcionalidade: Scripts de instalação
  Como usuário da CLI
  Quero que scripts de instalação não executem por padrão, exceto allowlist de addons oficiais

  @REQ-INST-06
  Cenário: Script postinstall de addon da comunidade nunca executa
    Dado um diretório da CLI vazio
    E o marcador de script "POSTINSTALL_MARKER" apontando para "postinstall.ran" no diretório da CLI
    Quando executo "addon install @modular-cli/fixture-postinstall --trust --json"
    Então o código de saída é 0
    E o arquivo "postinstall.ran" do diretório da CLI não existe

  @REQ-INST-06
  Cenário: Script allowlisted de addon oficial executa após o commit
    Dado um diretório da CLI vazio
    E o marcador de script "NATIVE_MARKER" apontando para "native.ran" no diretório da CLI
    Quando executo "addon install @modular-cli/fixture-native --json"
    Então o código de saída é 0
    E o arquivo "native.ran" do diretório da CLI existe
    E o arquivo "native.ran" do diretório da CLI contém "rebuilt"
