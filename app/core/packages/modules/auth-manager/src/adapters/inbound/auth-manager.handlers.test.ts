import { errAsync, cliError, okAsync, type HeadlessOutput } from "@modular-cli/sdk";
import { createTestContext, renderBlocks, runCommand } from "@modular-cli/sdk/testing";
import { expect, test, vi } from "vitest";
import { loginHandler, logoutHandler, statusHandler } from "./auth-manager.handlers.js";

const textOf = (output: HeadlessOutput): string =>
  renderBlocks(output.blocks ?? [], { width: 500 });

test("REQ-AUTH-04/05 login, status and logout expose session details without tokens", async () => {
  const session = {
    login: vi.fn(() =>
      okAsync({ userId: "u", userName: "User", scopes: ["openid"], expiresAt: 123 }),
    ),
    status: vi.fn(() => okAsync({ authenticated: false as const })),
    logout: vi.fn(() => okAsync(false)),
  };
  const context = { ...createTestContext({ addonId: "auth-manager" }), session };
  const handlers = {
    login: loginHandler,
    logout: logoutHandler,
    "auth status": statusHandler,
  };
  const cmd = (path: readonly string[]) => ({
    loadHeadless: async () => handlers[path.join(" ") as keyof typeof handlers],
  });
  const login = (
    await runCommand(cmd(["login"]), context, { args: {}, options: {} })
  )._unsafeUnwrap();
  expect(textOf(login)).toContain("User");
  expect(JSON.stringify(login)).not.toContain("accessToken");
  const status = (
    await runCommand(cmd(["auth", "status"]), context, { args: {}, options: {} })
  )._unsafeUnwrap();
  expect(status.data).toEqual({ authenticated: false });
  expect(textOf(status)).toContain("login");
  const logout = (
    await runCommand(cmd(["logout"]), context, { args: {}, options: {} })
  )._unsafeUnwrap();
  expect(textOf(logout)).toContain("sessão");
  expect(session.logout).toHaveBeenCalledOnce();
});

test("REQ-PRES-06 login shows a spinner while it waits and ends it with the outcome", async () => {
  const ok = createTestContext({ addonId: "auth-manager" });
  const session = {
    login: () => okAsync({ userId: "u", userName: "User", scopes: [], expiresAt: 1 }),
  };
  await runCommand({ loadHeadless: async () => loginHandler }, { ...ok, session } as never, {
    args: {},
    options: {},
  });
  expect(ok.captures.ui.map((event) => event.type)).toEqual(["spinner.start", "spinner.succeed"]);

  const failing = createTestContext({ addonId: "auth-manager" });
  const denied = await runCommand(
    { loadHeadless: async () => loginHandler },
    {
      ...failing,
      session: { login: () => errAsync(cliError.auth("AUTH_DENIED", "negado")) },
    } as never,
    { args: {}, options: {} },
  );
  expect(denied._unsafeUnwrapErr().code).toBe("AUTH_DENIED");
  expect(failing.captures.ui.map((event) => event.type)).toEqual(["spinner.start", "spinner.fail"]);
});
