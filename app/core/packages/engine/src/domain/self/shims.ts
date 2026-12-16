/** Render the installed POSIX shim without relying on a system Node.js. */
export function renderPosixShim(home: string): string {
  const quoted = `'${home.replaceAll("'", `'\\''`)}'`;
  return `#!/bin/sh
HOME_DIR=${quoted}
ATTEMPT=0
while [ "$ATTEMPT" -lt 5 ]; do
  IFS= read -r VERSION < "$HOME_DIR/versions/current" || exit 1
  VERSION_FILE="$HOME_DIR/versions/$VERSION/version.json"
  NODE_VER=$(sed -n 's/.*"nodeVersion"[[:space:]]*:[[:space:]]*"\\([^"]*\\)".*/\\1/p' "$VERSION_FILE")
  [ -n "$NODE_VER" ] || exit 1
  MARKER_DIR="$HOME_DIR/locks/run-$$-$ATTEMPT"
  if mkdir "$MARKER_DIR" 2>/dev/null; then
    "$HOME_DIR/runtime/$NODE_VER/bin/node" "$HOME_DIR/bin/version-guard.cjs" "$HOME_DIR" "$MARKER_DIR/started" "$@"
    RESULT=$?
    if [ -f "$MARKER_DIR/started" ]; then rm -rf "$MARKER_DIR"; exit "$RESULT"; fi
    rm -rf "$MARKER_DIR"
  fi
  ATTEMPT=$((ATTEMPT + 1))
done
exit 1
`;
}

/** Render a Windows command shim with delayed expansion disabled. */
export function renderWindowsShim(home: string): string {
  const escaped = home.replaceAll("%", "%%");
  return `@echo off\r
setlocal DisableDelayedExpansion\r
set "HOME_DIR=${escaped}"\r
set "ATTEMPT=0"\r
:retry\r
set /p "VERSION=" < "%HOME_DIR%\\versions\\current"\r
call "%HOME_DIR%\\versions\\%VERSION%\\version.cmd"\r
set "MARKER_DIR=%HOME_DIR%\\locks\\run-%RANDOM%-%RANDOM%"\r
mkdir "%MARKER_DIR%" 2>nul\r
if errorlevel 1 goto again\r
"%HOME_DIR%\\runtime\\%NODE_VER%\\node.exe" "%HOME_DIR%\\bin\\version-guard.cjs" "%HOME_DIR%" "%MARKER_DIR%\\started" %*\r
set "RESULT=%ERRORLEVEL%"\r
if exist "%MARKER_DIR%\\started" goto finished\r
rmdir /s /q "%MARKER_DIR%"\r
:again\r
set /a ATTEMPT+=1\r
if %ATTEMPT% LSS 5 goto retry\r
exit /b 1\r
:finished\r
rmdir /s /q "%MARKER_DIR%"\r
exit /b %RESULT%\r
`;
}
