# language: pt
Funcionalidade: Falhas induzidas
  Os dois executores precisam apontar o mesmo passo e encerrar os processos

  Contexto:
    Dado um diretório da CLI vazio

  Cenário: Asserção que falha
    Quando executo "--version"
    Então o código de saída é 7
    E o stdout está vazio

  Cenário: Processo filho encerra antes do marcador
    Quando executo "--version" e envio SIGINT quando o stderr contiver "marcador ausente"
    Então o código de saída é 0

  Cenário: Passo sem definição
    Quando faço algo que ninguém definiu
    Então o código de saída é 0
