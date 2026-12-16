# Design

## Context

Root ADR 0008 decided PKCE with a loopback redirect, a pluggable browser, a file token store and a local mock identity provider. `engine-host` ships an `AuthPort` that always answers `NO_SESSION`/`CAPABILITY_DENIED`, the policy (ADR 0009) and its development and test variants, and the lock and atomic-write adapters. This first implementation is intentionally minimal and provisional: it targets the local mock, and the real corporate integration is a future change. Motivation: see proposal.md.

## Goals / Non-Goals

**Goals:**

- A working session for addons locally and in acceptance tests, with tokens never leaving the CLI process except to audience hosts.
- The ports (`BrowserPort`, `TokenStorePort`) and policy section stable enough that the real integration replaces adapters, not flows.

**Non-Goals:**

- OIDC completeness (no `userinfo`, no ID token signature validation beyond what the token endpoint response guarantees over TLS/loopback, no nonce handling beyond `state`). Recorded as a known gap for the real integration.

## Decisions

### D1. Login pipeline

```mermaid
flowchart TD
  I[/policy.identity/] --> E1[E: discovery GET issuer/.well-known/openid-configuration]
  E1 -- unreachable --> F1[F: NETWORK/IDENTITY_PROVIDER_UNAVAILABLE]
  E1 --> P1[P: verifier, S256 challenge, state from injected random source]
  P1 --> E2[E: listen 127.0.0.1:0/callback]
  E2 --> P2[P: authorization URL]
  P2 --> E3[E: BrowserPort.open url]
  E3 --> E4[E: await callback or 120 s]
  E4 -- timeout --> F2[F: AUTH/LOGIN_TIMEOUT]
  E4 --> D1{state matches and code present?}
  D1 -- no --> F3[F: AUTH/LOGIN_FAILED]
  D1 -- yes --> E5[E: POST token endpoint code + verifier]
  E5 -- error --> F3
  E5 --> P3[P: decode claims -> session, expiry]
  P3 --> E6[E: write auth/tokens.json under auth lock, 0600]
  E6 --> O[/Ok session/]
  F1 & F2 & F3 --> C[E: close listener]
```

PKCE generation, URL building, claim decoding (base64url JSON payload, no signature check — see Non-Goals) and expiry checks are pure in `engine/src/domain/auth/`. The listener answers the callback with a short PT-BR HTML page and closes.

### D2. Browser adapters

- `headless`: `fetch(url, { redirect: 'manual' })`, then follows `Location` headers until the loopback URL, which it requests itself. Works with any provider that auto-approves (the mock).
- `open`: writes the URL to stderr; a future version opens the system browser.

The adapter is chosen by `policy.identity.browser` (`headless` in development and test policies, `open` in the embedded policy).

### D3. Token store and refresh

`auth/tokens.json`: `{ schemaVersion: 1, accessToken, refreshToken, expiresAt, scopes, claims: { sub, name } }`. Reads without lock (atomic replace by writers). Refresh takes the `auth` lock and re-reads the file because another process may have refreshed it. For expiry, refresh only if the re-read token is still expired. For a 401, refresh only if the re-read access token is still the token that received the 401; otherwise use the replacement. Write the result and release the lock. `expiresAt` uses a 30 s skew. A failed refresh deletes the file.

### D4. `fetch` with audiences

`audiences` are exact hostnames (port included when not default). For an audience host the broker sets `Authorization: Bearer`, sends, and on 401 refreshes once and retries once. For other hosts it returns `HOST_NOT_ALLOWED` without sending. The abort signal of the command is passed through.

### D5. Mock identity provider

Spike (task 1.1): run the open-source `mock-oauth2-server` image with interactive login disabled and confirm (a) the token endpoint rejects a wrong `code_verifier`, (b) refresh works, (c) tokens carry configurable `sub`, `name` and `scope` claims, (d) short token lifetimes can be configured for refresh tests. If (a) fails, write `server/auth-mock/` (Node, ~150 lines, authorize auto-approve + token with PKCE check + refresh + JWKS) and use it instead. Either way it runs in `server/compose.yaml` on `localhost:48085`.

### D6. Example and stub API

Acceptance and `task cli` use a small HTTP stub (`acceptance/support/devin-stub` and a compose service for manual use) that validates the bearer token against the mock's JWKS and serves `GET /sessions`. `addon-devin`'s `baseUrl` points to it, and its host is an audience in the development and test policies.

### D7. Module

`packages/modules/auth-manager`: commands `login`, `logout`, `auth status` (reserved roots from the SDK), using new module-api port `session` (`login`, `logout`, `status`) implemented by the engine. Added to the module lists of all policies.

## Failure mapping

| Failure | Category / code | Exit | PT-BR message (hint) |
| :--- | :--- | :--- | :--- |
| Issuer unreachable | NETWORK / IDENTITY_PROVIDER_UNAVAILABLE | 6 | `Não foi possível acessar o provedor de identidade.` (`Verifique sua conexão ou VPN.`) |
| Bad state, missing code, token endpoint error | AUTH / LOGIN_FAILED | 3 | `Falha no login.` (`Tente novamente.`) |
| No callback in 120 s | AUTH / LOGIN_TIMEOUT | 3 | `O login expirou sem resposta.` |
| Refresh rejected | AUTH / SESSION_EXPIRED | 3 | SDK message (`Execute modular-cli login.`) |
| Host not an audience | AUTH / HOST_NOT_ALLOWED | 3 | `O host <host> não pode receber a sessão do usuário.` |
| No session / missing scopes / not granted | AUTH / NO_SESSION, INSUFFICIENT_SCOPES, CAPABILITY_DENIED | 3 | SDK messages |
| Transport failure in `fetch` | NETWORK / REQUEST_FAILED | 6 | SDK message |
| Ctrl+C during login | CANCELLED / OPERATION_CANCELLED | 130 | SDK message; listener closed |

## Lazy-loading impact

The broker's network and listener code loads only when a command calls `AuthPort` or the `auth-manager` module runs; boot reads nothing from `auth/`. `node:http` for the listener is imported dynamically by the login flow.

## Test strategy

- **Unit / property:** PKCE (verifier length and charset, S256 matches RFC 7636 test vector), URL building, state comparison, claim decoding (malformed tokens never throw), expiry with skew, audience matching (property: token never attached to a non-audience host).
- **Integration (mock up):** login headless, wrong verifier rejected (spike assertion kept as a test), timeout, refresh on expiry and on 401, refresh rejected deletes tokens, two processes refreshing concurrently, tokens file mode, no token in any output with `--verbose --json`.
- **Acceptance (PT-BR):** `login.feature`, `sessao-em-addons.feature` (`addon-devin` lists sessions after login, `NO_SESSION` before, `HOST_NOT_ALLOWED` for a non-audience URL), `logout.feature`.

## Risks / Trade-offs

- [Claims are decoded without signature validation] → acceptable for the mock; the real integration must validate ID tokens or use `userinfo`; recorded in ADR 0008.
- [The mock image may not enforce PKCE] → spike first, own mock as fallback.
- [Loopback listener blocked by local firewall policies] → explicit timeout and error; only `127.0.0.1`.
- [Provisional design leaks into addons] → addons only see `AuthPort`, unchanged from `sdk-foundation`.

## Migration Plan

New files only. Replacing the mock with a real IdP later changes `policy.identity` and possibly the browser adapter; stored tokens from the mock are discarded by `logout` or on refresh failure.
