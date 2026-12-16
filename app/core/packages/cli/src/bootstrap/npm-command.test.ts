import { describe, expect, it } from "vitest";
import { npmCommandFor } from "./npm-command.js";

describe("REQ-INST-13 runtime npm wiring", () => {
  it("selects the bundled Node and npm for installed POSIX and Windows entries", () => {
    expect(
      npmCommandFor("/home/user/.modular-cli/runtime/26.15.0/bin/node", "linux", false),
    ).toEqual({
      node: "/home/user/.modular-cli/runtime/26.15.0/bin/node",
      cli: "/home/user/.modular-cli/runtime/26.15.0/lib/node_modules/npm/bin/npm-cli.js",
    });
    expect(npmCommandFor("C:\\cli home\\runtime\\26.15.0\\node.exe", "win32", false)).toEqual({
      node: "C:\\cli home\\runtime\\26.15.0\\node.exe",
      cli: "C:\\cli home\\runtime\\26.15.0\\node_modules\\npm\\bin\\npm-cli.js",
    });
  });
  it("leaves npm to the system for development and acceptance entries", () => {
    expect(npmCommandFor("/usr/bin/node", "linux", true)).toBeUndefined();
  });
});
