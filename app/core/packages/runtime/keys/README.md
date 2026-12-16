# Node.js release keyring

`pubring.kbx` is the Node.js release project's complete release keyring, obtained
from `https://github.com/nodejs/release-keys`. Refresh it with
`task runtime:refresh-keys` in `app/core` (or `task core:runtime:refresh-keys`
from the repository root). Review the key changes against the Node.js release
project before committing them. Builds use this vendored keyring, not the
machine's personal GPG trust store.
