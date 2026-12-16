import { ThemeProvider, colorEnabledFor } from "@modular-cli/tui-components";
import { render } from "ink";
import { PathConsent } from "./PathConsent.js";

export async function askPathConsent(bin: string): Promise<boolean> {
  let answer = false;
  let finished = false;
  let instance: ReturnType<typeof render> | undefined;
  const finish = (value: boolean): void => {
    if (finished) return;
    finished = true;
    answer = value;
    instance?.unmount();
  };
  instance = render(
    <ThemeProvider
      theme="dark"
      colorEnabled={colorEnabledFor(
        process.env["NO_COLOR"],
        typeof process.stderr.getColorDepth === "function"
          ? process.stderr.getColorDepth()
          : undefined,
      )}
    >
      <PathConsent bin={bin} onDone={finish} />
    </ThemeProvider>,
    { stdout: process.stderr, exitOnCtrlC: false, patchConsole: false },
  );
  if (finished) instance.unmount();
  await instance.waitUntilExit();
  return answer;
}
