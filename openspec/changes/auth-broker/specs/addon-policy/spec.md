# Spec Delta

## MODIFIED Requirements

### Requirement: REQ-POL-02 Policy content
The policy SHALL contain the module list (package name, permission ceiling), the catalog (package name, label, category, summary, `builtin`, permission ceiling, and `installScripts`: packages whose install scripts may run for that addon), the trusted registry hosts, `allowAddonInstall`, `allowCommunityAddons`, the community permission ceiling, which SHALL have `auth: false`, and an `identity` section (`issuer`, `clientId`, `scopes`, `audiences`, browser adapter).

#### Scenario: Invalid embedded policy
- **WHEN** the embedded policy fails validation (e.g. community ceiling with `auth: true`)
- **THEN** the CLI fails at boot with `INTERNAL/INVALID_POLICY` and exit 1, and a test prevents such a release

#### Scenario: Identity requires https outside loopback
- **WHEN** the policy's `issuer` uses `http` on a host other than `localhost` or `127.0.0.1`
- **THEN** policy validation fails with `INTERNAL/INVALID_POLICY` naming `identity.issuer`
