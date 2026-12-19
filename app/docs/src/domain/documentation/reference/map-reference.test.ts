import { describe, expect, it } from "vitest";
import { groupCommandPages, mapCommandReference } from "./map-reference";

const command = {
  path: ["hello", "say"],
  summary: "Cumprimenta",
  args: [{ name: "name" }],
  options: [{ name: "loud", type: "boolean" }],
  examples: ["modular-cli hello say Ana"],
};
const source = (commands: unknown[]) => ({
  "@modular-cli/addon-hello": {
    id: "hello",
    apiVersion: 1,
    description: "Hello",
    commandPrefix: "hello",
    permissions: {},
    configFields: [],
    commands,
  },
});

describe("REQ-DOC-03 public command reference", () => {
  it("reflects changed public arguments and flags without a second declaration", () => {
    const first = mapCommandReference(source([command]))._unsafeUnwrap();
    const second = mapCommandReference(
      source([{ ...command, options: [{ name: "quiet", type: "boolean" }] }]),
    )._unsafeUnwrap();
    expect(first[0]?.options[0]?.name).toBe("loud");
    expect(second[0]?.options[0]?.name).toBe("quiet");
    expect(second[0]?.args[0]?.name).toBe("name");
  });
  it("groups nested routes without losing their flags", () => {
    const pages = mapCommandReference(
      source([
        command,
        {
          ...command,
          path: ["hello", "greeting", "send"],
          options: [{ name: "quiet", type: "boolean" }],
        },
      ]),
    )._unsafeUnwrap();
    const grouped = groupCommandPages(pages);
    expect(grouped).toEqual([["hello", pages]]);
    expect(grouped[0]?.[1]?.find((page) => page.route === "hello/greeting/send")?.options).toEqual([
      { name: "quiet", type: "boolean" },
    ]);
  });

  it("rejects duplicate routes and names", () => {
    expect(mapCommandReference(source([command, command])).isErr()).toBe(true);
    expect(
      mapCommandReference(
        source([{ ...command, options: [command.options[0], command.options[0]] }]),
      ).isErr(),
    ).toBe(true);
  });
  it("rejects missing and unsupported metadata", () => {
    expect(mapCommandReference({}).isErr()).toBe(true);
    expect(mapCommandReference(source([{ ...command, summary: "" }])).isErr()).toBe(true);
    expect(
      mapCommandReference(
        source([{ ...command, options: [{ name: "foo", type: "object" }] }]),
      ).isErr(),
    ).toBe(true);
    expect(mapCommandReference(source([{ ...command, unknown: true }])).isErr()).toBe(true);
  });
});
