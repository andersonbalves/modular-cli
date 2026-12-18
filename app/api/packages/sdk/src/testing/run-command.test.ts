import { err, errAsync, ok, okAsync } from "neverthrow";
import { describe, expect, test } from "vitest";
import { cliError } from "../domain/errors/cli-error.js";
import type { CommandDefinition, HeadlessModule } from "../domain/manifest/command-definition.js";
import { createTestContext } from "./create-test-context.js";
import { runCommand } from "./run-command.js";

const commandWith = (
  load: () => Promise<HeadlessModule>,
): Pick<CommandDefinition, "loadHeadless"> => ({
  loadHeadless: load,
});

describe("REQ-TKIT-06 runCommand", () => {
  test("a successful command resolves to its Ok output, with input and context", async () => {
    const context = createTestContext({ addonId: "skills" });
    const outcome = await runCommand(
      commandWith(async () => ({
        execute: (input, ctx) =>
          ok({ data: { name: String(input.args["name"]), addon: ctx.addonId } }),
      })),
      context,
      { args: { name: "x" }, options: {} },
    );
    expect(outcome._unsafeUnwrap()).toEqual({ data: { name: "x", addon: "skills" } });
  });

  test("an async handler (ResultAsync) is awaited; the input defaults to empty", async () => {
    const outcome = await runCommand(
      commandWith(async () => ({
        execute: (input) => okAsync({ data: Object.keys(input.args).length }),
      })),
      createTestContext(),
    );
    expect(outcome._unsafeUnwrap()).toEqual({ data: 0 });
  });

  test("a handler returning Err resolves to that Err", async () => {
    const failure = cliError.notFound("SKILL_NOT_FOUND", "m");
    const sync = await runCommand(
      commandWith(async () => ({ execute: () => err(failure) })),
      createTestContext(),
    );
    const async = await runCommand(
      commandWith(async () => ({ execute: () => errAsync(failure) })),
      createTestContext(),
    );
    expect(sync._unsafeUnwrapErr()).toBe(failure);
    expect(async._unsafeUnwrapErr()).toBe(failure);
  });

  test("a throwing handler is INTERNAL/UNEXPECTED_FAILURE with the thrown value as cause", async () => {
    const boom = new Error("boom");
    const outcome = await runCommand(
      commandWith(async () => ({
        execute: () => {
          throw boom;
        },
      })),
      createTestContext({ addonId: "skills" }),
    );
    const error = outcome._unsafeUnwrapErr();
    expect(`${error.category}/${error.code}`).toBe("INTERNAL/UNEXPECTED_FAILURE");
    expect(error.message).toBe("Erro inesperado em skills.");
    expect(error.cause).toBe(boom);
  });

  test("a rejecting loadHeadless is the same failure", async () => {
    const boom = new Error("import failed");
    const outcome = await runCommand(
      commandWith(() => Promise.reject(boom)),
      createTestContext(),
    );
    expect(outcome._unsafeUnwrapErr().cause).toBe(boom);
  });

  test("a handler that returns something else is a failure, not a crash", async () => {
    const outcome = await runCommand(
      commandWith(async () => ({ execute: () => ({ data: 1 }) as never })),
      createTestContext(),
    );
    expect(outcome._unsafeUnwrapErr().code).toBe("UNEXPECTED_FAILURE");
  });
});

describe("REQ-TKIT-07 determinism", () => {
  test("the same command run twice with equal options produces equal captures", async () => {
    const command = commandWith(async () => ({
      execute: (_input, ctx) => {
        ctx.logger.info("start", { n: 1 });
        ctx.telemetry.track("ran", { n: 1 });
        return ctx.telemetry.span("outer", (span) => {
          span.setAttribute("k", "v");
          return ctx.telemetry
            .span("inner", () => okAsync(1))
            .andThen(() => ctx.auth.fetch("https://api.example.com/x"))
            .map(() => ({ data: "done" }));
        });
      },
    }));
    const run = async () => {
      const context = createTestContext({ http: () => new Response("{}", { status: 200 }) });
      await runCommand(command, context);
      return JSON.stringify(context.captures);
    };
    const first = await run();
    expect(await run()).toBe(first);
    expect(first).toContain("span-2");
  });

  test("REQ-ADDON-05 a view-only command fails with TUI_REQUIRED naming the command", async () => {
    const outcome = await runCommand({ path: ["skills", "browse"] }, createTestContext());
    const error = outcome._unsafeUnwrapErr();
    expect(`${error.category}/${error.code}`).toBe("VALIDATION/TUI_REQUIRED");
    expect(error.details).toEqual({ command: "skills browse" });
  });
});
