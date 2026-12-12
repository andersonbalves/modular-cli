# language: pt
Funcionalidade: Códigos de saída
  Para saber o resultado sem ler a saída
  Como script ou agente
  Quero códigos de saída estáveis

  Contexto:
    Dado um diretório da CLI com os addons de fixture instalados

  @REQ-CMD-08
  Cenário: Sucesso é zero
    Quando executo "valid hello"
    Então o código de saída é 0

  @REQ-CMD-08
  Cenário: A falha usa o código da categoria
    Quando executo "valid falha"
    Então o código de saída é 4

  @REQ-CMD-08
  Cenário: Erro de uso é dois
    Quando executo "valid inexistente"
    Então o código de saída é 2
    E o stderr contém "Comando desconhecido 'inexistente'."
    E o stdout está vazio

  @REQ-CMD-08 @REQ-CMD-05
  Cenário: A interface interativa devolve o código da view
    Quando executo "tui mostrar --simulate-tui"
    Então o código de saída é 5

  @REQ-CMD-05
  Cenário: Com --json o comando roda sem interface
    Quando executo "tui mostrar --simulate-tui --json"
    Então o código de saída é 0
    E o JSON tem "data.modo" igual a "\"headless\""

  @REQ-CMD-05
  Cenário: Com --no-tui o comando roda sem interface
    Quando executo "tui mostrar --simulate-tui --no-tui"
    Então o código de saída é 0
    E o stdout contém "modo headless"

  @REQ-CMD-05
  Cenário: Em CI o comando roda sem interface
    Dado a variável de ambiente "CI" com o valor "1"
    Quando executo "tui mostrar --simulate-tui"
    Então o código de saída é 0
    E o stdout contém "modo headless"
