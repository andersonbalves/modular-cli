# configuration-management Specification

## Purpose

Lets the user read and change CLI preferences, per-addon settings and secrets from the CLI while keeping `config.yaml` a user-owned, hand-editable file.

## Requirements

### Requirement: REQ-CFG-01 Show and get
`config show` SHALL print the effective `cli` settings with the source of each value (file or default) and the path of `config.yaml`. `config get <key>` SHALL print one effective value; an unknown key SHALL fail with `NOT_FOUND/UNKNOWN_SETTING` listing valid keys.

#### Scenario: Default value
- **WHEN** `config.yaml` does not set `cli.theme`
- **THEN** `config get cli.theme` prints `dark` and `config show` marks it as default

### Requirement: REQ-CFG-02 Targeted set preserving the file
`config set <key> <value>` SHALL validate the value, then change only that key in `config.yaml`, preserving comments, ordering and other content, writing atomically under the `config` lock. Invalid values SHALL fail with `VALIDATION/INVALID_SETTING_VALUE` and leave the file unchanged.

#### Scenario: Comments preserved
- **WHEN** `config.yaml` has comments and the user runs `config set cli.theme light`
- **THEN** only the theme value changes and every comment remains

#### Scenario: Invalid value
- **WHEN** the user runs `config set cli.telemetry.enabled maybe`
- **THEN** the command fails with `VALIDATION/INVALID_SETTING_VALUE`, exit 2, and the file is unchanged

#### Scenario: Unparseable file
- **WHEN** `config.yaml` is not valid YAML
- **THEN** `config set` fails with `VALIDATION/CONFIG_FILE_INVALID` naming the line and does not overwrite the file

### Requirement: REQ-CFG-03 Policy keys are not settings
Keys that belong to the policy (`trustedRegistries`, `allowAddonInstall`, `allowCommunityAddons`) SHALL be rejected by `config set` with `VALIDATION/UNKNOWN_SETTING` and a hint that they are defined by the CLI policy.

#### Scenario: Trying to trust a registry
- **WHEN** the user runs `config set cli.trustedRegistries evil.example`
- **THEN** the command fails with `VALIDATION/UNKNOWN_SETTING` and the file is unchanged

### Requirement: REQ-CFG-04 Addon settings and secrets
`config addon <id>` SHALL show the addon's declared fields with values (secrets masked). `config addon <id> set <key> <value>` SHALL validate against the field type and choices; non-secret values go to the addon's section in `config.yaml`, and secret values go to `state/secrets.json` (0600) and never to `config.yaml`.

#### Scenario: Secret is not written to YAML
- **WHEN** the user sets field `token` declared `secret: true`
- **THEN** the value is stored in `state/secrets.json`, `config.yaml` is unchanged, and the command output masks it

#### Scenario: Secret write overlaps uninstall
- **WHEN** a secret setting is changed while an addon is being uninstalled
- **THEN** the operations coordinate through the secrets lock and do not overwrite unrelated secrets

#### Scenario: Undeclared key
- **WHEN** the user sets a key the addon does not declare
- **THEN** the command fails with `NOT_FOUND/UNKNOWN_SETTING` listing the declared fields

### Requirement: REQ-CFG-05 Reset
`config reset` SHALL ask for confirmation (or require `--yes` in headless mode), move `config.yaml` to a timestamped backup next to it, and leave all defaults in effect. It SHALL NOT touch `state/` or the addon home.

#### Scenario: Headless without confirmation
- **WHEN** `config reset --json` runs without `--yes`
- **THEN** it fails with `VALIDATION/CONFIRMATION_REQUIRED`, exit 2, and nothing changes
