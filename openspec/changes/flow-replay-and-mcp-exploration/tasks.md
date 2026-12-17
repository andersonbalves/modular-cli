# Tasks

## 1. Synthetic replay

- [x] 1.1 REQ-REPLAY-01, REQ-REPLAY-02 — Write failing fixture decoder and trace comparison tests for unsupported versions, secrets, reordered or unused effects and missing responses. Verify safe first-difference paths.
- [x] 1.2 REQ-REPLAY-01, REQ-REPLAY-02 — Implement allowlist validation and pure trace comparison. Generate repeatable clock and ID sequences and verify equal decisions for equal inputs.
- [ ] 1.3 REQ-REPLAY-01, REQ-REPLAY-02 — Inject memory ports into the installation pilot. Exercise success, denial and failure fixtures with real I/O traps. Document the versioned format and verify PT-BR @REQ-REPLAY-01 examples.

## 2. MCP prototype

- [ ] 2.1 REQ-MCP-01, REQ-MCP-02 — Write failing selection and schema tests for writes, missing metadata, addon commands, invalid input and direct calls to hidden tools. Verify host dispatch stays untouched.
- [ ] 2.2 REQ-MCP-01, REQ-MCP-02 — Implement the explicit stdio entry for self commands and self describe. Verify a local client can list and invoke only approved tools and ordinary CLI boot loads no MCP dependency.
- [ ] 2.3 REQ-MCP-01, REQ-MCP-02 — Exercise grant revocation, unavailable consent, malformed output and host failure under @REQ-MCP-02. Verify safe errors and unchanged home contents. Document the trial, limitations and removal procedure.
- [ ] 2.4 REQ-MCP-01, REQ-MCP-02 — Reconcile the flow.mmd and README evidence with the implementation, update the glossary where terms changed, record the ADR on synthetic replay boundaries and opt-in MCP exposure and update docs/ROADMAP.md. Verify links and requirement IDs.

## 3. Integration checks

- [ ] 3.1 REQ-REPLAY-01, REQ-REPLAY-02, REQ-MCP-01, REQ-MCP-02 — Run pnpm run check and pnpm run build in app/core. Record commands, versions and results including openspec validate flow-replay-and-mcp-exploration --strict.
- [ ] 3.2 REQ-REPLAY-01, REQ-REPLAY-02, REQ-MCP-01, REQ-MCP-02 — Run the isolated replay and stdio suites, then both ordinary acceptance runners. Record the command lines and verify no experimental entry ships.
