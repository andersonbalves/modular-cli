# Inicialização

O launcher seleciona a versão ativa e inicia um guard com seu runtime. O guard
adquire um lease compartilhado e confere o ponteiro antes de carregar a CLI,
mantendo o lease enquanto o comando executa. Na primeira execução, um processo auxiliar usa o lock do engine para preparar runtime,
versão e shims antes de gravar o ponteiro. A configuração de PATH ocorre após
a liberação do lock, com consentimento quando há terminal interativo.

| Requisito | Evidência |
|---|---|
| REQ-INSTL-01 | `packages/cli/test/launcher.test.cjs`, `scripts/test-installed.mjs` |
| REQ-INSTL-02 | `packages/cli/test/launcher.test.cjs` |
| REQ-INSTL-03 | `adapters/outbound/self/shims.int.test.ts` |
| REQ-INSTL-04 | `adapters/outbound/self/path-integration.test.ts`, `tui/path-consent/PathConsent.test.tsx` |
| REQ-RT-01 | `packages/cli/test/launcher.test.cjs` |

Especificação: `openspec/changes/runtime-distribution/specs/cli-installation/spec.md`.
