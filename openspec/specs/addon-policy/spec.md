# addon-policy Specification

## Purpose

Defines the policy that decides trust and permissions for addons (catalog, trusted registries, install rules and permission ceilings) and how the effective permissions of an addon are calculated on every run.

## Requirements

### Requirement: REQ-POL-01 Policy source
The engine SHALL obtain the policy only from a policy source supplied at wiring time. The CLI SHALL ship an embedded policy in its source code; no file in the CLI home, environment variable or flag SHALL change it.

#### Scenario: config.yaml cannot add a trusted registry
- **WHEN** `config.yaml` contains `trustedRegistries: ["evil.example"]`
- **THEN** the value is ignored, a warning names the unknown key, and trust is computed from the embedded policy

### Requirement: REQ-POL-02 Policy content
The policy SHALL contain the module list (package name, permission ceiling), the catalog (package name, label, category, summary, `builtin`, permission ceiling, and `installScripts`: packages whose install scripts may run for that addon), the trusted registry hosts, `allowAddonInstall`, `allowCommunityAddons`, the community permission ceiling, which SHALL have `auth: false`, an `identity` section (`issuer`, `clientId`, `scopes`, `audiences`, browser adapter), and a `telemetry` section (OTLP `endpoint`, `propagationTargets`, outbox size limit, `sampleRate` between 0 and 1, `auditAlwaysOn`).

#### Scenario: Invalid embedded policy
- **WHEN** the embedded policy fails validation (e.g. community ceiling with `auth: true`)
- **THEN** the CLI fails at boot with `INTERNAL/INVALID_POLICY` and exit 1, and a test prevents such a release

#### Scenario: Identity requires https outside loopback
- **WHEN** the policy's `issuer` uses `http` on a host other than `localhost` or `127.0.0.1`
- **THEN** policy validation fails with `INTERNAL/INVALID_POLICY` naming `identity.issuer`

#### Scenario: Invalid sample rate
- **WHEN** the policy sets `telemetry.sampleRate: 1.5`
- **THEN** policy validation fails with `INTERNAL/INVALID_POLICY` naming `telemetry.sampleRate`

#### Scenario: config.yaml cannot redirect telemetry
- **WHEN** `config.yaml` contains `cli.telemetry.endpoint`
- **THEN** the key is ignored with an unknown-key warning and data is exported to the policy endpoint

### Requirement: REQ-POL-03 Trust tier computation
The trust tier SHALL be computed on every run and never read from disk: `builtin` for modules and built-in catalog addons; `official` for catalog packages installed from the registry whose resolved host is trusted; `community` for everything else.

#### Scenario: Catalog package from a tarball
- **WHEN** a catalog package was installed from a local tarball
- **THEN** its trust tier is `community`

#### Scenario: Catalog package from an untrusted registry
- **WHEN** a catalog package's lockfile `resolved` host is not in the trusted registries
- **THEN** its trust tier is `community`

#### Scenario: Trust ignores the manifest
- **WHEN** a manifest contains `trustTier: "official"` and the package is not in the catalog
- **THEN** its trust tier is `community`

### Requirement: REQ-POL-04 Effective permissions
Effective permissions SHALL be: declared ∩ ceiling for `builtin` and `official`; declared ∩ community ceiling ∩ user grant for `community`, except `local` origin (development directories), which SHALL receive declared ∩ community ceiling without a grant. Modules SHALL receive their catalog ceiling without a grant. `auth` SHALL always be denied for `tarball` and `local` origins. The same rules SHALL apply to `env` and `spawn`.

#### Scenario: Official declares above ceiling
- **WHEN** an official addon declares `env: ["A", "B"]` and its ceiling is `env: ["A"]`
- **THEN** it receives `env: ["A"]` and a `security.permission_above_ceiling` audit event names `B`

#### Scenario: Community auth is never granted
- **WHEN** a community addon declares `auth: true` and `state/addons.json` records `auth: true` as granted
- **THEN** its effective `auth` is false

#### Scenario: Community env needs a grant
- **WHEN** a community addon declares `env: ["TOKEN"]` and has no grant
- **THEN** `getEnv("TOKEN")` returns `undefined`

#### Scenario: Community spawn needs a grant
- **WHEN** an installed community addon declares `spawn: ["devin"]` and has no grant
- **THEN** `process.spawn("devin", [])` resolves to `AUTH/CAPABILITY_DENIED`

#### Scenario: Development directory receives its declarations
- **WHEN** an addon loaded from `MODULAR_CLI_DEV_ADDONS` declares `spawn: ["devin"]`, `env: ["TOKEN"]` and `auth: true`, and the community ceiling is `{ auth: false, env: ["*"], spawn: ["*"] }`
- **THEN** its effective permissions are `spawn: ["devin"]`, `env: ["TOKEN"]` and `auth: false`

#### Scenario: Monotonic (property)
- **WHEN** effective permissions are computed for any inputs
- **THEN** they are a subset of the declared permissions and of the ceiling

### Requirement: REQ-POL-05 Denied use is audited
The first use in a run of a permission an addon does not effectively have SHALL record one audit event with addon id, trust tier, origin and the permission.

#### Scenario: Repeated denied env reads
- **WHEN** an addon reads an ungranted variable three times
- **THEN** exactly one `security.env_denied` event is recorded for that variable

### Requirement: REQ-POL-06 Ceilings carry spawn
Every permission ceiling in the policy (modules, catalog entries and the community ceiling) SHALL carry a `spawn` list of executable names, where `"*"` allows any valid name. The embedded policy SHALL give modules `spawn: []` and the community ceiling `spawn: ["*"]`, so a community addon starts a process only with the user's grant.

#### Scenario: Ceiling without spawn
- **WHEN** a ceiling in the embedded policy has no `spawn` list
- **THEN** policy validation fails with `INTERNAL/INVALID_POLICY` naming the ceiling

#### Scenario: Catalog ceiling limits spawn
- **WHEN** an official addon declares `spawn: ["devin", "bash"]` and its ceiling is `spawn: ["devin"]`
- **THEN** it receives `spawn: ["devin"]` and a `security.permission_above_ceiling` audit event names `bash`
