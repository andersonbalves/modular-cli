# language: pt
Funcionalidade: Replay sintético da instalação
  Como mantenedor da CLI
  Quero repetir a instalação com entradas sintéticas
  Para perceber quando uma decisão ou efeito muda

  @REQ-REPLAY-01
  Esquema do Cenário: O mesmo fixture reproduz a mesma instalação
    Quando executo o replay do fixture "<fixture>"
    Então o replay termina com código 0 e status "match"

    Exemplos:
      | fixture              |
      | install-success      |
      | consent-refused      |
      | registry-unavailable |

  @REQ-REPLAY-01
  Cenário: A primeira diferença é apontada por caminho
    Dado uma cópia do fixture "install-success" em que o npm instala outra versão
    Quando executo o replay do fixture alterado
    Então o replay termina com código 1 e status "divergence"
    E o caminho informado é "effects[4].input.specs[0]"

  @REQ-REPLAY-02
  Cenário: Um segredo é recusado sem ser ecoado
    Dado uma cópia do fixture "install-success" com um token sintético
    Quando executo o replay do fixture alterado
    Então o replay termina com código 1 e status "invalid"
    E a saída não contém "synthetic-token-value"
