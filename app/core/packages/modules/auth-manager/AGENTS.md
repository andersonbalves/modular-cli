# @modular-cli/auth-manager

Built-in privileged module exposing `login`, `logout` and `auth status` through `ModuleContext.session`. It depends only on the SDK and module API; authentication, storage and locking are implemented in the engine. Never expose access or refresh tokens in output.

The manifest loads headless handlers lazily. Tests use the public SDK test context and a fake session port; integration and acceptance tests run against the local mock issuer.
