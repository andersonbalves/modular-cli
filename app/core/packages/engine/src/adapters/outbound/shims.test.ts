import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { renderPosixShim, renderWindowsShim } from "../../domain/self/shims.js";

describe("REQ-INSTL-03 shim templates", () => {
  it("quotes Windows paths and forwards arguments and the exit code", () => {
    const shim = renderWindowsShim("C:\\Users\\Name With Space\\.modular-cli");
    expect(shim).toContain('set "HOME_DIR=C:\\Users\\Name With Space\\.modular-cli"');
    expect(shim).toContain('"%HOME_DIR%\\runtime\\%NODE_VER%\\node.exe" "%ENTRY%" %*');
    expect(shim).toContain("exit /b %ERRORLEVEL%");
  });

  it("runs without system Node and preserves arguments and exit code", () => {
    const base = mkdtempSync(join(tmpdir(), "modular shim 'quoted' "));
    try {
      mkdirSync(join(base, "versions", "0.1.0"), { recursive: true });
      mkdirSync(join(base, "runtime", "26.15.0", "bin"), { recursive: true });
      writeFileSync(join(base, "versions", "current"), "0.1.0\n");
      writeFileSync(
        join(base, "versions", "0.1.0", "version.json"),
        JSON.stringify({ nodeVersion: "26.15.0", entry: join(base, "entry with space.js") }),
      );
      const node = join(base, "runtime", "26.15.0", "bin", "node");
      writeFileSync(node, '#!/bin/sh\nprintf "%s\\n" "$@"\nexit 7\n');
      chmodSync(node, 0o755);
      const shim = join(base, "shim");
      writeFileSync(shim, renderPosixShim(base));
      chmodSync(shim, 0o755);
      const path = join(base, "path without node");
      mkdirSync(path);
      symlinkSync("/usr/bin/sed", join(path, "sed"));
      const result = spawnSync(shim, ["argument with space", "two"], {
        encoding: "utf8",
        env: { PATH: path },
      });
      expect(result.status).toBe(7);
      expect(result.stdout.split("\n").slice(0, 3)).toEqual([
        join(base, "entry with space.js"),
        "argument with space",
        "two",
      ]);
    } finally {
      rmSync(base, { recursive: true, force: true });
    }
  });
});
