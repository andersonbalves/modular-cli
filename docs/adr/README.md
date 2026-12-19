# Architecture Decision Records

Cross-cutting decisions that apply to every project (api, core, addons). Decisions that belong to a single project live in that project's own `docs/adr/` and travel with it when it moves to its own repository:

- `app/api/docs/adr/`
- `app/core/docs/adr/`

| # | Decision | Status |
| :--- | :--- | :--- |
| [0001](0001-errors-as-values.md) | Errors as values across the addon contract | accepted |
| [0002](0002-two-stage-lazy-loading.md) | Two-stage lazy loading and a single instance of shared packages | accepted |
| [0003](0003-bundled-node-runtime.md) | Bundled Node.js runtime and npm | accepted |
| [0004](0004-cli-home-layout-and-self-update.md) | CLI home layout and atomic self-update | accepted |
| [0005](0005-host-owned-telemetry-pipeline.md) | Host-owned telemetry pipeline: outbox and detached OTLP worker | accepted |
| [0006](0006-w3c-trace-context-propagation.md) | W3C trace context propagation to corporate services | accepted |
| [0007](0007-quality-toolchain.md) | Quality toolchain | accepted |
| [0008](0008-pkce-loopback-auth-with-pluggable-browser.md) | PKCE loopback authentication with a pluggable browser | accepted |
| [0009](0009-embedded-addon-policy-behind-policy-source.md) | Embedded addon policy behind a policy source port | accepted |
| [0010](0010-two-acceptance-executors.md) | Two acceptance executors over one Gherkin corpus | accepted |
| [0011](0011-flow-directories-and-lazy-composition.md) | Flow directories and lazy adapter composition | accepted |
| [0012](0012-test-evidence-and-incremental-enforcement.md) | Test evidence and incremental enforcement | partially superseded by 0015 |
| [0013](0013-read-only-diagnostics-and-conformance-versioning.md) | Read-only diagnostics and conformance versioning | accepted |
| [0014](0014-synthetic-replay-boundaries-and-opt-in-mcp-exposure.md) | Synthetic replay boundaries and opt-in MCP exposure | accepted |
| [0015](0015-unit-twin-and-typed-test-suffixes.md) | One unit twin per behavioral file and typed test suffixes | accepted |
| [0016](0016-host-owned-headless-presentation.md) | Host-owned headless presentation over a shared pure UI core | accepted |
| [0017](0017-supervised-restart-and-development-links.md) | Supervised restart over in-process reload; development links under a commit guard | accepted |
| [0018](0018-static-documentation-site.md) | Static documentation site | accepted |
| [0019](0019-reproducible-terminal-capture.md) | Reproducible terminal capture | accepted |
| [0020](0020-native-documentation-reference.md) | Native documentation reference | proposed |
| [0021](0021-versioned-component-gifs.md) | Versioned component GIFs | accepted |
| [0022](0022-process-port-and-spawn-permission.md) | Process port and spawn permission | accepted |
| [0023](0023-agent-client-and-acp-wrappers.md) | Agent client and ACP wrappers | accepted (package decision superseded by 0024) |
| [0024](0024-api-supplies-capabilities-addons-own-protocols.md) | The API supplies capabilities; addons own protocols and layouts | accepted |

Format: short MADR (Context, Decision, Consequences, Alternatives considered). New decisions take the next number; superseded ones keep their file and change status to `superseded by NNNN`.
