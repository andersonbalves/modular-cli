# language: pt
Funcionalidade: Sanitização da telemetria
  Para que dado pessoal e credencial nunca saiam da máquina
  Como pessoa que usa a CLI
  Quero que a telemetria seja sanitizada antes de ser gravada e enviada

  Contexto:
    Dado que os coletores de telemetria estão no ar
    E um diretório da CLI com os addons de fixture instalados

  @REQ-TEL-03
  Cenário: Token e e-mail de um log chegam ao coletor redigidos
    Quando executo "telemetria trabalhar --json --debug-telemetry"
    Então o código de saída é 0
    E o stderr contém registros de telemetria de um único trace
    E o stderr contém "Bearer [REDACTED]"
    E o stderr não contém "eyJhbGciOiJIUzI1NiJ9"
    E o stderr não contém "ana.silva@acme.example.com"
    E o coletor Datadog emulado recebe o log "Bearer [REDACTED]" do trace
    E nada do coletor Datadog emulado contém "eyJhbGciOiJIUzI1NiJ9"
    E nada do coletor Datadog emulado contém "ana.silva@acme.example.com"
