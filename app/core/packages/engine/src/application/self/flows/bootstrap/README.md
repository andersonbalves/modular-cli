# Inicialização

O launcher seleciona a versão ativa e a executa com seu runtime. Na primeira
execução, um processo auxiliar usa o lock do engine para preparar runtime,
versão e shims antes de gravar o ponteiro. A configuração de PATH ocorre após
a liberação do lock, com consentimento quando há terminal interativo.

| Requisito | Evidência |
|---|---|
| REQ-INSTL-01 | `packages/cli/test/launcher.test.cjs`, `scripts/test-installed.mjs` |
| REQ-INSTL-02 | `packages/cli/test/launcher.test.cjs` |
| REQ-INSTL-03 | `adapters/outbound/shims.test.ts` |
| REQ-INSTL-04 | `adapters/outbound/path-integration.test.ts`, `tui/path-consent/PathConsent.test.tsx` |
| REQ-RT-01 | `packages/cli/test/launcher.test.cjs` |

Especificação: `openspec/changes/runtime-distribution/specs/cli-installation/spec.md`.
