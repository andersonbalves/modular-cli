import { describe, expect, test } from "vitest";
import {
  checkCommand,
  checkDuplicatePaths,
  defineCommand,
  isValidSegment,
  type CommandDefinition,
} from "./command-definition.js";

const loadHeadless = () => Promise.reject(new Error("never loaded"));
const command: CommandDefinition = { path: ["skills", "list"], summary: "Lista", loadHeadless };
const texts = (raw: unknown) => checkCommand(raw, 0).issues.map((issue) => issue.text);

describe("REQ-ADDON-04 command definition", () => {
  test("defineCommand returns the same object", () => {
    expect(defineCommand(command)).toBe(command);
  });

  test.each(["a", "list-all", "v2"])("%s is a valid segment", (segment) => {
    expect(isValidSegment(segment)).toBe(true);
  });

  test.each(["", "List", "2a", "a--b", "a_b", 1])("%o is not a valid segment", (segment) => {
    expect(isValidSegment(segment)).toBe(false);
  });

  test("copies a full valid command without calling its loaders", () => {
    const raw = {
      ...command,
      description: "d",
      examples: ["skills list"],
      args: [{ name: "name", required: true, variadic: true, description: "n" }],
      options: [{ name: "all", short: "a", type: "boolean", required: false, description: "o" }],
      resolveMode: () => "headless" as const,
      loadTui: loadHeadless,
    };
    const checked = checkCommand(raw, 0);
    expect(checked.issues).toEqual([]);
    expect(checked.value).toEqual(raw);
    expect(checked.value?.path).not.toBe(raw.path);
  });

  test("names the command path in every problem found", () => {
    expect(
      texts({ path: ["x"], summary: " ", examples: [1], loadHeadless: 1, loadTui: 1 }),
    ).toEqual([
      "commands[x].summary: deve ser um texto não vazio",
      "commands[x].examples: deve ser uma lista de textos",
      "commands[x].loadHeadless: deve ser uma função",
      "commands[x].loadTui: deve ser uma função",
    ]);
  });

  test("REQ-ADDON-09 a command with neither loader fails, naming the command path", () => {
    expect(texts({ path: ["skills", "list"], summary: "Lista" })).toEqual([
      "commands[skills list]: deve declarar loadHeadless, loadTui ou ambos",
    ]);
    expect(texts({ path: ["x"], summary: "x", loadHeadless: undefined })).toEqual([
      "commands[x]: deve declarar loadHeadless, loadTui ou ambos",
    ]);
  });

  test("REQ-ADDON-05 a view-only command is valid and keeps no headless loader", () => {
    const loadTui = () => Promise.resolve({ View: () => null });
    const checked = checkCommand({ path: ["skills", "browse"], summary: "Navega", loadTui }, 0);
    expect(checked.issues).toEqual([]);
    expect(checked.value).toEqual({ path: ["skills", "browse"], summary: "Navega", loadTui });
    expect(checked.value).not.toHaveProperty("loadHeadless");
  });

  test("rejects a non-object, an invalid path, bad args and bad options", () => {
    expect(texts(null)).toEqual(["commands[0]: deve ser um objeto"]);
    expect(texts({ ...command, path: [] })[0]).toContain("commands[0].path:");
    const args = [{ name: "a", variadic: true }, { name: "b" }];
    expect(texts({ ...command, args })[0]).toContain('o argumento variádico "a"');
    const options = [{ name: "a", type: "date", short: "ab" }];
    expect(texts({ ...command, options })).toEqual([
      'commands[skills list].options[0].type: deve ser "string", "number" ou "boolean"',
      "commands[skills list].options[0].short: deve ser uma única letra",
    ]);
  });

  test("a string option may take its value optionally; other types may not", () => {
    const resume = { name: "resume", type: "string", valueOptional: true };
    const checked = checkCommand({ ...command, options: [resume] }, 0);
    expect(checked.issues).toEqual([]);
    expect(checked.value?.options?.[0]).toEqual(resume);
    expect(
      texts({ ...command, options: [{ name: "n", type: "number", valueOptional: true }] }),
    ).toEqual(['commands[skills list].options[0].valueOptional: só vale para opções "string"']);
    expect(
      texts({ ...command, options: [{ name: "s", type: "string", valueOptional: "sim" }] }),
    ).toEqual(["commands[skills list].options[0].valueOptional: deve ser booleano"]);
  });

  test("reports each duplicated path once", () => {
    const other = { ...command, path: ["skills", "show"] };
    expect(checkDuplicatePaths([command, other])).toEqual([]);
    expect(checkDuplicatePaths([command, command, command])).toEqual([
      { text: 'commands: o caminho "skills list" está duplicado' },
    ]);
  });
});
