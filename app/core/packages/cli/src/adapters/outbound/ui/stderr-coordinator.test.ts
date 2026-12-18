import { describe, expect, test } from "vitest";
import { createStderrCoordinator } from "./stderr-coordinator.js";

const ESC = String.fromCharCode(27);
const CLEAR = `\r${ESC}[2K`;

const setup = (fails = false) => {
  const writes: string[] = [];
  const coordinator = createStderrCoordinator((text) => {
    if (fails) throw new Error("EPIPE");
    writes.push(text);
  });
  return { writes, coordinator };
};

describe("REQ-PRES-10 stderr coordinator", () => {
  test("a log line without an active line is written as it is", () => {
    const { writes, coordinator } = setup();
    coordinator.log("oi\n");
    expect(writes).toEqual(["oi\n"]);
  });

  test("the active line is cleared before a log line and redrawn after it", () => {
    const { writes, coordinator } = setup();
    coordinator.show("⠋ trabalhando");
    writes.length = 0;
    coordinator.log("[info] x: oi\n");
    expect(writes).toEqual([`${CLEAR}[info] x: oi\n⠋ trabalhando`]);
  });

  test("a log line without a newline still ends its line before the redraw", () => {
    const { writes, coordinator } = setup();
    coordinator.show("barra");
    writes.length = 0;
    coordinator.log("aviso");
    expect(writes).toEqual([`${CLEAR}aviso\nbarra`]);
  });

  test("the cursor is hidden once with the first line and restored once", () => {
    const { writes, coordinator } = setup();
    coordinator.show("a");
    coordinator.show("b");
    expect(writes.filter((text) => text === `${ESC}[?25l`)).toHaveLength(1);
    coordinator.clear();
    coordinator.restoreCursor();
    coordinator.restoreCursor();
    expect(writes.filter((text) => text === `${ESC}[?25h`)).toHaveLength(1);
  });

  test("clearing with no active line writes nothing, and a cleared line is not redrawn", () => {
    const { writes, coordinator } = setup();
    coordinator.clear();
    expect(writes).toEqual([]);
    coordinator.show("a");
    coordinator.clear();
    writes.length = 0;
    coordinator.log("x\n");
    expect(writes).toEqual(["x\n"]);
  });

  test("a stderr that throws never throws back (REQ-PRES-09)", () => {
    const { coordinator } = setup(true);
    expect(() => {
      coordinator.show("a");
      coordinator.log("b\n");
      coordinator.clear();
      coordinator.restoreCursor();
    }).not.toThrow();
  });
});
