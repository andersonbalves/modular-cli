# language: pt
Funcionalidade: Conversa com o Devin
  Para conversar com o Devin sem sair da CLI
  Como pessoa que usa a CLI
  Quero que o comando devin só abra num terminal interativo

  @REQ-DEVIN-02
  Cenário: Fora de um terminal o comando devin é recusado sem iniciar o Devin
    Dado um diretório da CLI vazio
    E o addon de exemplo "devin" é um addon em desenvolvimento
    E a variável de ambiente "CI" com o valor "true"
    Quando executo "devin --json"
    Então o código de saída é 2
    E o stdout é um único documento JSON
    E o JSON tem "error.code" igual a "\"TUI_REQUIRED\""
    E o JSON tem "error.category" igual a "\"VALIDATION\""
