# Legacy migration toward FCIS

Rewrites are rarely justified. Migrate slice by slice, driven by change: the slices that are touched most, or are riskiest, go first.

## Plan structure

1. **Inventory**: list contexts and use cases; for each, current shape (where rules live, where effects happen), change frequency (git log), risk (money, auth, data integrity), test coverage.
2. **Prioritize**: high change frequency × high risk first. Leave stable, low-risk code alone.
3. **Per slice, the strangler steps**:
   1. Pin current behavior with characterization tests at the outer boundary (integration or acceptance), before touching anything.
   2. Extract pure decisions: pull rule code out of services/controllers into functions that take values. Pass time/ids/loaded state in. Unit-test them without mocks.
   3. Make failures explicit: replace exception-driven expected outcomes with typed results inside the slice; map them at the adapter.
   4. Collapse pass-through layers into one orchestrator that reads like the flow; write `flow.mmd`.
   5. Add the missing consistency control (version check, constraint) with an integration test proving it.
   6. Move files into the `layer > domain` layout (`domain/<domain>/{models,decisions}`, `application/<domain>/flows/<flow>`, `adapters/{inbound,outbound}`, `bootstrap/`).
4. **Boundary check rollout**: add the core-import check scoped to migrated slices only, widening as slices migrate, so the baseline never worsens.

## Report addition

Add to the review report:

```markdown
## Migration plan
| Order | Slice | Why now | Steps | Evidence to add |
|---|---|---|---|---|
| 1 | payments/refund | high churn, money | 1-5 | characterization IT, PBT conservation |
```

Keep each step independently mergeable, with tests green after each.
