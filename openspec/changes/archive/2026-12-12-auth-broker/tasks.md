# Tasks

Projects: `app/core`, `app/addons-examples` (devin), `server/`. Each task starts with the failing test it names.

## 1. Mock identity provider

- [x] 1.1 Spike D5: add the mock OAuth2 server to `server/compose.yaml` (`localhost:48085`, auto-approve); write integration tests asserting wrong `code_verifier` is rejected, refresh works, claims and short lifetimes are configurable; if PKCE is not enforced, implement `server/auth-mock/` and point the tests to it; record the outcome in this change
- [x] 1.2 Add `task auth:up`/`auth:down` (or include in `registry:up`); verify with the tests from 1.1

## 2. Policy

- [x] 2.1 REQ-POL-02 (modified): failing decoder tests for `identity` (required fields, https outside loopback, browser value); implement in `validate-policy.ts`; add `identity` to embedded (`open`), development and test (`headless`, mock issuer, stub audience) policies

## 3. Engine domain

- [x] 3.1 REQ-AUTH-01: failing unit/property tests for PKCE (RFC 7636 vector), state, authorization URL, claim decoding (malformed never throws) and expiry with skew; implement `domain/auth/`
- [x] 3.2 REQ-EXEC-05 (modified): failing property test that the token is never attached to a non-audience host; implement audience matching

## 4. Engine adapters and flows

- [x] 4.1 REQ-AUTH-03: failing integration tests for `TokenStorePort` file adapter (0600, atomic, delete); implement
- [x] 4.2 REQ-AUTH-02: failing tests for `headless` (follows redirects to loopback) and `open` (prints URL) adapters; implement
- [x] 4.3 REQ-AUTH-01/02: write `application/auth/login.flow` `flow.mmd` + README from D1; failing flow tests (success, wrong state, timeout, issuer down, Ctrl+C closes listener); implement with the loopback listener
- [x] 4.4 REQ-AUTH-06: failing integration tests (expired token refresh, 401 retry once, refresh rejected deletes tokens, concurrent refresh under `auth` lock); implement refresh
- [x] 4.5 REQ-EXEC-05 (modified): failing tests for the real `AuthPort` (session from claims, scopes, `NO_SESSION`, `HOST_NOT_ALLOWED` without sending, `CAPABILITY_DENIED` unchanged); replace `auth-unavailable.ts`

## 5. Module and example

- [x] 5.1 REQ-AUTH-04/05: create `auth-manager` with `login`, `logout`, `auth status` over a new module-api `session` port; failing handler tests; add to all policies' module lists and `builtin-manifests.json`
- [x] 5.2 D6: implement the devin HTTP stub (JWKS validation) for acceptance and a compose service for manual use; update `addon-devin` (`baseUrl` default to the stub in development) and its tests; publish dev

## 6. Acceptance

- [x] 6.1 Write `login.feature`, `sessao-em-addons.feature`, `logout.feature` (PT-BR, tagged `@REQ-AUTH-NN`, `@REQ-EXEC-05`) and make them pass; include the no-token-in-output check with `--verbose --json`

## 7. Documentation and roadmap

- [x] 7.1 Check root ADR 0008 (provisional note written with this change) against the implementation, including the spike outcome; add `GLOSSARY.md` terms (*Identity provider*, *Audience*); README (PT-BR) and AGENTS (EN) for `auth-manager`
- [x] 7.2 Update `ROADMAP.md`: `auth-broker` status

## 8. Gates

- [x] 8.1 Run `task check` in `app/core` and `app/addons-examples` and the acceptance suite with registry and mock up; record the exact commands and results in this change

## Workflow follow-up

- D5 spike: `ghcr.io/navikt/mock-oauth2-server:8.0.1` enforces S256 PKCE and supports refresh, configured claims and a 60-second lifetime. `node --test --test-reporter=spec server/auth-mock.test.mjs`: 2 passed against the compose service.
- D6: development initializes `config.yaml` with the stub URL only when the file is absent; existing user configuration is preserved. The shared stub serves both `/sessions` and the addon's existing `/v1/sessions`. `pnpm run publish:dev` in `app/addons-examples`: checks passed and both addons were published to the local registry.
- Gates: `task registry:up` (repository root): passed; `task check` (`app/core`): passed, 657 tests passed and 1 skipped, 90.08% line coverage; `task check` (`app/addons-examples`): passed, 83 tests; `pnpm --filter modular-cli-acceptance exec cucumber-js features/login.feature features/sessao-em-addons.feature features/logout.feature` (`app/core`): passed, 78 scenarios and 561 steps (the configured paths included the full suite); `openspec validate auth-broker --strict`: passed.

- Run `openspec validate auth-broker --strict` before applying.
- Archive only after `engine-host` is archived (MODIFIED deltas on `addon-execution` and `addon-policy`), and after `addon-lifecycle` if both modify `addon-policy` in the same period.
