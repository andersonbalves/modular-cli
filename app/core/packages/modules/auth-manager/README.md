# @modular-cli/auth-manager

Módulo embutido para gerenciar a sessão do usuário.

- `login` inicia a autorização PKCE e armazena os tokens no diretório da CLI.
- `auth status` mostra o usuário, os escopos e a expiração, sem exibir tokens.
- `logout` remove os tokens locais; encerrar uma sessão inexistente também é seguro.

No desenvolvimento, execute `task registry:up` para iniciar o provedor mock e o stub Devin. `task cli -- login` usa o navegador headless. Para uma home de desenvolvimento nova, `task cli` cria `config.yaml` com o endereço do stub; um arquivo existente é preservado.

O armazenamento usa `auth/tokens.json` com permissão 0600. O adaptador `open` imprime a URL para abertura manual. Esta integração é provisória e usa um provedor mock; veja a [ADR 0008](../../../../../docs/adr/0008-pkce-loopback-auth-with-pluggable-browser.md).
