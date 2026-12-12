# language: pt
Funcionalidade: Instância única de react e tui-components
  Para que uma view de addon use hooks sem o erro "Invalid hook call"
  Como autor de addon
  Quero que meu addon use o react e o tema do host

  @REQ-DISC-09
  Cenário: Um addon que traz o próprio react renderiza com hooks
    Dado um diretório da CLI com os addons de fixture instalados
    Quando executo "reactown mostrar --simulate-tui"
    Então o código de saída é 7
    E o stdout contém "hooks ok 7"
    E o stderr não contém "Invalid hook call"

  @REQ-DISC-09
  Cenário: Uma view de addon usa o tui-components do host
    Dado um diretório da CLI com os addons de fixture instalados
    Quando executo "tui mostrar --simulate-tui"
    Então o código de saída é 5
    E o stdout contém "interface pronta"
