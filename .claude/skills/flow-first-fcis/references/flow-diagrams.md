# Flow diagrams reference

Every non-trivial use case has a Mermaid flowchart next to its code (`flow.mmd` in the slice). Trivial CRUD can share a context-level diagram. The diagram explains how data travels through the implementation; it is not a class diagram and does not document every call.

## Three levels

1. **System**: contexts, boundaries, integrations, main paths. Few relations. `docs/flows/system.mmd`.
2. **Feature** (the main one): inputs, transformations, decisions, effects, failures, outputs. `<slice>/flow.mmd`.
3. **Complex rule** (optional): a decision matrix, state machine or sub-flow that deserves its own detail. Link it from the feature diagram's node label or the slice README.

If a diagram needs many crossings, extract sub-flows and link them. Sequence diagrams are optional, for timing, concurrency or protocols a flowchart cannot convey.

## Conventions

- `flowchart TD`, business labels in quotes: `V["P: validate order id"]`.
- Prefix every node: **P** pure transformation, **D** decision, **E** effect, **F** failure exit. Prefixes carry meaning without relying on color; the classDefs below add color.
- Every edge leaving a D or E node is labeled with its outcome (`|Invalid|`, `|Not found|`, `|I/O failure|`, `|Committed|`).
- Every failure terminates in an F node that names the external result (`F: 404`, `F: exit 2`).
- Authentication done by the transport adapter is stated in the legend, not drawn as a step.
- Node order matches the statement order in the shell orchestrator. A reviewer should be able to read code and diagram side by side.
- Keep node ids short and stable (`V`, `R`, `U`, `C`, `S`, `O`): the traceability table references paths like `V → R → U → C → S → O`.

## Color classes

```text
classDef pure fill:#dff4e7,stroke:#357249,color:#15351f
classDef effect fill:#dceafb,stroke:#315d93,color:#19304d
classDef fail fill:#fbe5e5,stroke:#a34545,color:#4c1717
```

Assign `pure` to P and D nodes, `effect` to E nodes, `fail` to F nodes.

## Keeping it in sync

Update `flow.mmd` in the same change as the code whenever a step, branch, effect or failure mapping changes. Pure refactors that keep the steps need no diagram edit. Validate syntax if the project has a Mermaid CLI pinned (e.g. `mmdc -i flow.mmd -o /tmp/flow.svg`); otherwise review it rendered.

## Template

See [../assets/flow.mmd](../assets/flow.mmd).
