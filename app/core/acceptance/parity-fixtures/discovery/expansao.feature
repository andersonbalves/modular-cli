# language: pt
@funcionalidade
Funcionalidade: Descoberta

  Contexto:
    Dado um diretório da CLI vazio

  @simples
  Cenário: Cenário simples
    Quando executo "--version"
    Então o código de saída é 0

  @tabela
  Esquema do Cenário: Exemplos de saída
    Quando executo "<args>"
    Então o código de saída é <codigo>

    Exemplos:
      | args      | codigo |
      | --version | 0      |
      | --help    | 0      |

    @extra
    Exemplos:
      | args    | codigo |
      | naoHa   | 2      |

  Cenário: Passo sem definição
    Quando faço algo que ninguém definiu
    Então o código de saída é 0
