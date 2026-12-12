// Fixture addon for process-level integration tests. Plain objects: no imports needed.
const command = (name, summary, execute) => ({
  path: ["probe", name],
  summary,
  loadHeadless: async () => ({ execute }),
});

// Like a pending network call: a timer keeps the event loop alive until the signal aborts.
const waitForAbort = (signal) =>
  new Promise((resolve) => {
    const keepAlive = setTimeout(resolve, 20_000);
    const done = () => {
      clearTimeout(keepAlive);
      resolve();
    };
    if (signal.aborted) done();
    else signal.addEventListener("abort", done, { once: true });
  });

export default {
  id: "probe",
  name: "Probe",
  version: "1.0.0",
  apiVersion: 1,
  description: "Fixture for process-level tests",
  commands: [
    command("ok", "Succeeds", async () => ({
      isOk: () => true,
      isErr: () => false,
      value: { data: { hello: "mundo" }, message: "Olá, mundo." },
    })),
    // Honors the abort signal but "succeeds" late: the host must still report cancellation.
    command("honors", "Waits for the abort signal", async (_input, context) => {
      context.logger.info("ready");
      await waitForAbort(context.signal);
      return {
        isOk: () => true,
        isErr: () => false,
        value: { data: "late success", message: "SUCESSO TARDIO" },
      };
    }),
    // Ignores the signal for a long time: only a second SIGINT gets out.
    command("stubborn", "Ignores the abort signal", async (_input, context) => {
      context.logger.info("ready");
      await new Promise((resolve) => setTimeout(resolve, 20_000));
      return { isOk: () => true, isErr: () => false, value: { data: null } };
    }),
    command("throws", "Throws", async () => {
      throw new Error("segredo interno");
    }),
  ],
};
