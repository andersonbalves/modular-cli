import { describe, expect, it } from "vitest";
import { ExampleCode } from "./example-code";

describe("REQ-GUIDE-02 ExampleCode", () => {
  it("shows the compiled example file", async () => {
    // The code block highlights asynchronously on the server; its input is what matters here.
    const { props } = await ExampleCode({ file: "spinner.tsx" });
    expect(props).toMatchObject({ lang: "tsx" });
    expect(props.code).toContain('import { Spinner } from "@modular-cli/tui-components";');
    expect(props.code).toContain("Buscando skills");
  });

  it("shows SDK and functional programming examples from their folders", async () => {
    const { props } = await ExampleCode({ file: "sdk/comandos.ts" });
    expect(props).toMatchObject({ lang: "ts" });
    expect(props.code).toContain("defineCommand");
  });

  it("refuses a path outside the examples and names a missing file", async () => {
    await expect(ExampleCode({ file: "../secret.tsx" })).rejects.toThrow("inválido");
    await expect(ExampleCode({ file: "other/x.ts" })).rejects.toThrow("inválido");
    await expect(ExampleCode({ file: "nope.tsx" })).rejects.toThrow("nope.tsx");
  });
});
