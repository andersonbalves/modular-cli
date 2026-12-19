# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

### Requirement: REQ-POL-06 Ceilings carry spawn
Every permission ceiling in the policy (modules, catalog entries and the community ceiling) SHALL carry a `spawn` list of executable names, where `"*"` allows any valid name. The embedded policy SHALL give modules `spawn: []` and the community ceiling `spawn: ["*"]`, so a community addon starts a process only with the user's grant.

#### Scenario: Ceiling without spawn
- **WHEN** a ceiling in the embedded policy has no `spawn` list
- **THEN** policy validation fails with `INTERNAL/INVALID_POLICY` naming the ceiling

#### Scenario: Catalog ceiling limits spawn
- **WHEN** an official addon declares `spawn: ["devin", "bash"]` and its ceiling is `spawn: ["devin"]`
- **THEN** it receives `spawn: ["devin"]` and a `security.permission_above_ceiling` audit event names `bash`
