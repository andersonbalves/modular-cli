import { describe, expect, test } from "vitest";
import { createUiFake, type UiEvent } from "./ui-fake.js";

describe("REQ-TKIT-02 ui fake", () => {
  test("records spinner calls in order with their arguments", () => {
    const events: UiEvent[] = [];
    const spinner = createUiFake(events).spinner("lendo");
    spinner.update("lendo mais");
    spinner.succeed("lido");
    spinner.fail();
    spinner.stop();
    expect(events).toEqual([
      { type: "spinner.start", label: "lendo" },
      { type: "spinner.update", label: "lendo mais" },
      { type: "spinner.succeed", text: "lido" },
      { type: "spinner.fail" },
      { type: "spinner.stop" },
    ]);
  });

  test("records progress calls with defaults left out", () => {
    const events: UiEvent[] = [];
    const progress = createUiFake(events).progress({ total: 3, label: "baixando" });
    progress.advance();
    progress.advance(2);
    progress.set(3, "quase");
    progress.set(3);
    progress.done();
    progress.fail();
    expect(events).toEqual([
      { type: "progress.start", total: 3, label: "baixando" },
      { type: "progress.advance" },
      { type: "progress.advance", by: 2 },
      { type: "progress.set", value: 3, label: "quase" },
      { type: "progress.set", value: 3 },
      { type: "progress.done" },
      { type: "progress.fail" },
    ]);
  });

  test("progress without a label records no label; nothing is written anywhere", () => {
    const events: UiEvent[] = [];
    createUiFake(events).progress({ total: 1 });
    expect(events).toEqual([{ type: "progress.start", total: 1 }]);
  });
});
