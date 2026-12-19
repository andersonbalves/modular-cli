# Runtime (build dos pacotes `@modular-cli/runtime-<os>-<cpu>`)

Esta pasta não é um pacote npm publicado. Ela contém a ferramenta que gera, a partir da distribuição oficial do Node.js, um pacote por plataforma com o binário do Node.js e o npm embutido.

- `build-runtimes.mjs`: baixa o tarball oficial, verifica `SHASUMS256.txt` e a assinatura GPG com as chaves vendorizadas em `keys/` (falha fechada em qualquer divergência) e gera os pacotes em `dist/`.
- `keys/`: chaveiro usado na verificação. Atualize com `task runtime:refresh-keys`.
- `test/`: testes estruturais dos pacotes (entradas, `os`/`cpu`, versão exata, `runtime.json`), de publicação no Verdaccio e de deriva de versão entre `cli` e runtime.

Cada pacote gerado declara `os` e `cpu` e contém `runtime.json` com `nodeVersion`, `npmVersion` e o checksum da origem. O `@modular-cli/cli` lista os cinco pacotes como `optionalDependencies`, então o npm instala apenas o da plataforma atual.

Decisões: [ADR 0003](../../../docs/adr/0003-bundled-node-runtime.md). Guia de instalação: [instalação e manutenção](../../../../app/docs/content/docs/documentacao/instalacao.mdx).
