import { describe, expect, it } from "vitest";
import { renderProfileBlock, windowsPathCommand } from "./profile-block.js";

describe("REQ-INSTL-04/05 profile blocks", () => {
  it("uses shell-specific PATH commands", () => {
    expect(renderProfileBlock("bash", "/home/a b/bin")).toContain("export PATH=");
    expect(renderProfileBlock("zsh", "/home/a b/bin")).toContain("export PATH=");
    expect(renderProfileBlock("fish", "/home/a b/bin")).toContain("fish_add_path");
  });
  it("builds a user PATH command without setx and escapes PowerShell strings", () => {
    const add = windowsPathCommand("C:\\Users\\O'Brien\\bin", "add");
    expect(add).toContain("O''Brien");
    expect(add).toContain("[Environment]::GetEnvironmentVariable('Path', 'User')");
    expect(add).toContain("[Environment]::SetEnvironmentVariable('Path'");
    expect(add).not.toMatch(/setx|reg query/i);
    expect(windowsPathCommand("C:\\x", "remove")).toContain("-ine");
  });
});
