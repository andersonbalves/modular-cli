# Inventário de evidência de testes — addons-examples

Retrato gerado por `pnpm run evidence --list` (REQ-GATE-13). Os mapeamentos revisados e as exceções ficam em [`evidence.config.ts`](./evidence.config.ts); o estado atual é o da execução do comando.

```text
grouped packages/devin/src/adapters/inbound/devin.handlers.ts (addon behaviour suite: packages/devin/src/index.test.ts)
grouped packages/devin/src/domain/sessions.ts (addon behaviour suite: packages/devin/src/index.test.ts)
twin    packages/devin/src/index.ts (packages/devin/src/index.test.ts)
grouped packages/hello/src/adapters/inbound/hello.handlers.ts (addon behaviour suite: packages/hello/src/index.test.ts)
twin    packages/hello/src/domain/greeting.ts (packages/hello/src/domain/greeting.test.ts)
twin    packages/hello/src/index.ts (packages/hello/src/index.test.ts)
twin    packages/hello/src/tui/AskView.tsx (packages/hello/src/tui/AskView.test.tsx)
twin    packages/hello/src/tui/ask-view.state.ts (packages/hello/src/tui/ask-view.state.test.ts)
grouped packages/skills/src/adapters/inbound/skills.handlers.ts (addon behaviour suite: packages/skills/src/index.test.ts)
grouped packages/skills/src/domain/skills.ts (addon behaviour suite: packages/skills/src/index.test.ts)
twin    packages/skills/src/index.ts (packages/skills/src/index.test.ts)
twin    packages/skills/src/tui/SkillsView.tsx (packages/skills/src/tui/SkillsView.test.tsx)
evidence: 7 twin, 5 grouped, 0 exempt, 0 missing; 0 blocking (report mode)
```
