# user-authentication Specification

## Purpose

Defines how a user starts and ends a session with the identity provider configured by the CLI policy, how the CLI keeps and refreshes the tokens, and what the user can see about the current session.


## Requirements

### Requirement: REQ-AUTH-01 Login with PKCE and loopback redirect
`modular-cli login` SHALL run Authorization Code with PKCE (S256) against the policy's identity provider, receive the code on `http://127.0.0.1:<random port>/callback`, reject a callback whose `state` differs, exchange the code with the verifier, and store the tokens.

#### Scenario: Successful login against the mock
- **WHEN** the user runs `modular-cli login` with the development policy and the mock server up
- **THEN** the command succeeds with a PT-BR message naming the user, and `auth/tokens.json` exists with mode 0600

#### Scenario: Wrong state
- **WHEN** the callback arrives with a `state` different from the one sent
- **THEN** the login fails with `AUTH/LOGIN_FAILED`, exit 3, and no tokens are stored

#### Scenario: Identity provider unreachable
- **WHEN** the issuer cannot be reached
- **THEN** the login fails with `NETWORK/IDENTITY_PROVIDER_UNAVAILABLE`, exit 6

### Requirement: REQ-AUTH-02 Browser adapter
The authorization URL SHALL be opened through a browser adapter selected by configuration: `headless` performs the request and follows the redirect itself; `open` prints the URL for the user and waits for the callback. The login SHALL time out after 120 seconds with `AUTH/LOGIN_TIMEOUT`.

#### Scenario: Open adapter prints the URL
- **WHEN** the `open` adapter is selected
- **THEN** stderr shows the authorization URL and the CLI waits for the callback

#### Scenario: Timeout
- **WHEN** no callback arrives within 120 seconds
- **THEN** the login fails with `AUTH/LOGIN_TIMEOUT`, the listener is closed and no tokens are stored

### Requirement: REQ-AUTH-03 Token storage
Tokens SHALL be stored only in `auth/tokens.json`, created with owner-only permissions and replaced atomically under the `auth` lock. Tokens SHALL NOT appear in stdout, stderr, logs, telemetry or `--json` output.

#### Scenario: Tokens never printed
- **WHEN** `login`, `auth status` or any command runs with `--verbose` and `--json`
- **THEN** no access or refresh token value appears in any output

### Requirement: REQ-AUTH-04 Status
`auth status` SHALL report whether there is a session and, if so, user id, user name, scopes and access token expiration. With `--json`, `data` SHALL contain these fields and no token.

#### Scenario: No session
- **WHEN** no tokens are stored
- **THEN** `auth status` succeeds with `data.authenticated: false` and a hint to run `modular-cli login`

### Requirement: REQ-AUTH-05 Logout
`logout` SHALL delete the stored tokens. Without a session it SHALL succeed with a message saying there was no session.

#### Scenario: Logout
- **WHEN** the user logs out
- **THEN** `auth/tokens.json` no longer exists and addon calls to `requireSession()` resolve `AUTH/NO_SESSION`

### Requirement: REQ-AUTH-06 Refresh
When the access token is expired, or a request to an audience host returns 401, the broker SHALL refresh once with the refresh token and retry the request once. When refresh fails, it SHALL delete the stored tokens and resolve `AUTH/SESSION_EXPIRED`.

#### Scenario: Expired access token
- **WHEN** an addon calls `auth.fetch` with an expired access token and a valid refresh token
- **THEN** the request succeeds with a new token and `auth/tokens.json` is updated

#### Scenario: Refresh rejected
- **WHEN** the refresh token is rejected
- **THEN** `auth.fetch` resolves `AUTH/SESSION_EXPIRED` and the stored tokens are deleted

#### Scenario: Concurrent refresh
- **WHEN** two CLI processes need a refresh at the same time
- **THEN** one refreshes under the `auth` lock and the other uses the refreshed tokens without a second refresh
