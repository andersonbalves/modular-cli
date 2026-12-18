import { cliError, err, type HeadlessModule, type HeadlessOutput } from "@modular-cli/sdk";
import { greet } from "../../domain/greeting.js";

const greeted = (raw: unknown) =>
  greet(raw).map(({ name, greeting }): HeadlessOutput => ({
    data: { name, greeting },
    blocks: [{ kind: "status", level: "success", text: greeting }],
  }));

export const sayHandler: HeadlessModule = {
  execute(input) {
    return greeted(input.args["name"] ?? "mundo");
  },
};

export const askHandler: HeadlessModule = {
  execute(input) {
    const name = input.args["name"];
    if (name === undefined) {
      return err(
        cliError.validation("NAME_REQUIRED", "Informe o nome.", {
          hint: "Execute modular-cli hello ask <name>, ou sem --json em um terminal interativo.",
        }),
      );
    }
    return greeted(name);
  },
};
