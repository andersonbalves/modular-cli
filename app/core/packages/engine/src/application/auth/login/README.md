# Login

Authorization Code with PKCE and a loopback callback. See the [specification](../../../../../../../../openspec/specs/user-authentication/spec.md) and [flow](login.flow.mmd).

| Requirement | Evidence |
| --- | --- |
| REQ-AUTH-01 | `login.flow.test.ts`, `auth.test.ts` |
| REQ-AUTH-02 | `login.flow.test.ts`, `auth-loopback.test.ts`, `auth-browser.test.ts` |
| REQ-AUTH-03 | `token-store.test.ts`; the injected save operation acquires the auth lock |
| REQ-AUTH-04 | `session-port.test.ts`; `acceptance/features/login.feature` |
| REQ-AUTH-05 | `session-port.test.ts`; `acceptance/features/logout.feature`, `sessao-em-addons.feature` |
| REQ-AUTH-06 | `refresh.flow.test.ts`, `auth-broker.test.ts`, `auth-lock.test.ts`; `acceptance/features/sessao-em-addons.feature` |
| REQ-EXEC-05 | `auth-broker.test.ts`, `audience.test.ts`; `acceptance/features/sessao-em-addons.feature` |
| REQ-POL-02 | `validate-policy.test.ts`, `embedded-policy.test.ts` |

The listener is loaded dynamically. Its lifecycle belongs to the flow, including cancellation and failures.
The [authenticated request and refresh flow](../refresh/refresh.flow.mmd) limits each request to one refresh attempt.
