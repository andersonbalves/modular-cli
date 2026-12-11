import { describe, expect, test } from "vitest";
import { parseDevDirectories } from "./dev-directories.js";

describe("REQ-DISC-08 parseDevDirectories", () => {
  test.each([
    [undefined, []],
    ["", []],
    [" , ,", []],
    ["/a,/b", ["/a", "/b"]],
    [" ./x , /a ,/a", ["/work/x", "/a"]],
  ])("%j", (value, expected) => {
    expect(parseDevDirectories(value, "/work")).toEqual(expected);
  });
});
