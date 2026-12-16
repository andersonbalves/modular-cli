# runtime-packaging Specification

## Purpose

Defines how each CLI release obtains, verifies and distributes its pinned Node.js runtime and npm for every supported platform.

## Requirements

### Requirement: REQ-RT-01 Supported platforms
Each release SHALL publish `@modular-cli/runtime-<os>-<cpu>` for `linux-x64`, `linux-arm64`, `darwin-arm64`, `darwin-x64` and `win32-x64`, each declaring only its `os` and `cpu`, all listed as `optionalDependencies` of `@modular-cli/cli` at the exact release version.

#### Scenario: npm picks one runtime
- **WHEN** `@modular-cli/cli` is installed on linux-x64
- **THEN** only `@modular-cli/runtime-linux-x64` is installed among the runtime packages

#### Scenario: Unsupported platform
- **WHEN** the launcher runs on a platform without a runtime package
- **THEN** it fails with `INTERNAL/UNSUPPORTED_PLATFORM` naming the platform and the supported list, exit 1

### Requirement: REQ-RT-02 Verified official binaries
The build SHALL download the pinned Node.js version from the official distribution, verify `SHASUMS256.txt` against the Node.js release GPG keys and each archive against its checksum, and refuse to produce a package on any mismatch.

#### Scenario: Tampered archive
- **WHEN** a downloaded archive's SHA-256 differs from `SHASUMS256.txt`
- **THEN** the build fails naming the archive and no runtime package is produced

### Requirement: REQ-RT-03 Package content
A runtime package SHALL contain the `node` binary (`node.exe` on Windows), the npm distributed with that Node.js version, the Node.js license, and a `runtime.json` with Node version, npm version, platform and source checksum; nothing else.

#### Scenario: Structural check
- **WHEN** any runtime package tarball is inspected (all five platforms)
- **THEN** it contains exactly the listed entries, and `runtime.json` matches the pinned version and its platform

### Requirement: REQ-RT-04 Pinned version per release
`@modular-cli/cli` SHALL declare the Node.js version it requires; the build SHALL fail if the runtime packages were built for a different version.

#### Scenario: Version drift
- **WHEN** the cli declares Node 26.15.0 and a runtime package contains 26.14.0
- **THEN** the release build fails naming both versions
