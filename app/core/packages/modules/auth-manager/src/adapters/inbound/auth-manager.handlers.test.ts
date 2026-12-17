import { okAsync } from "@modular-cli/sdk";
import { createTestContext, runCommand } from "@modular-cli/sdk/testing";
import { expect, test, vi } from "vitest";
import manifest from "../../index.js";

test("REQ-AUTH-04/05 login, status and logout expose session details without tokens", async () => {
  const session = {
    login: vi.fn(() =>
      okAsync({ userId: "u", userName: "User", scopes: ["openid"], expiresAt: 123 }),
    ),
    status: vi.fn(() => okAsync({ authenticated: false as const })),
    logout: vi.fn(() => okAsync(false)),
  };
  const context = { ...createTestContext({ addonId: "auth-manager" }), session };
  const cmd = (path: string[]) =>
    manifest.commands.find((c) => c.path.join(" ") === path.join(" "))!;
  const login = (
    await runCommand(cmd(["login"]), context, { args: {}, options: {} })
  )._unsafeUnwrap();
  expect(login.message).toContain("User");
  expect(JSON.stringify(login)).not.toContain("accessToken");
  const status = (
    await runCommand(cmd(["auth", "status"]), context, { args: {}, options: {} })
  )._unsafeUnwrap();
  expect(status.data).toEqual({ authenticated: false });
  expect(status.message).toContain("login");
  const logout = (
    await runCommand(cmd(["logout"]), context, { args: {}, options: {} })
  )._unsafeUnwrap();
  expect(logout.message).toContain("sessão");
  expect(session.logout).toHaveBeenCalledOnce();
});
