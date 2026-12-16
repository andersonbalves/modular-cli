/** Render the installed POSIX shim without relying on a system Node.js. */
export function renderPosixShim(home: string): string {
  const quoted = `'${home.replaceAll("'", `'\\''`)}'`;
  return `#!/bin/sh
HOME_DIR=${quoted}
IFS= read -r VERSION < "$HOME_DIR/versions/current" || exit 1
VERSION_FILE="$HOME_DIR/versions/$VERSION/version.json"
NODE_VER=$(sed -n 's/.*"nodeVersion"[[:space:]]*:[[:space:]]*"\\([^"]*\\)".*/\\1/p' "$VERSION_FILE")
ENTRY=$(sed -n 's/.*"entry"[[:space:]]*:[[:space:]]*"\\([^"]*\\)".*/\\1/p' "$VERSION_FILE")
[ -n "$NODE_VER" ] && [ -n "$ENTRY" ] || exit 1
exec "$HOME_DIR/runtime/$NODE_VER/bin/node" "$ENTRY" "$@"
`;
}

/** Render a Windows command shim with delayed expansion disabled. */
export function renderWindowsShim(home: string): string {
  const escaped = home.replaceAll("%", "%%");
  return `@echo off\r
setlocal DisableDelayedExpansion\r
set "HOME_DIR=${escaped}"\r
set /p "VERSION=" < "%HOME_DIR%\\versions\\current"\r
call "%HOME_DIR%\\versions\\%VERSION%\\version.cmd"\r
"%HOME_DIR%\\runtime\\%NODE_VER%\\node.exe" "%ENTRY%" %*\r
exit /b %ERRORLEVEL%\r
`;
}
