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
      value: { data: { hello: "mundo" }, blocks: [{ kind: "text", text: "Olá, mundo." }] },
    })),
    // Honors the abort signal but "succeeds" late: the host must still report cancellation.
    command("honors", "Waits for the abort signal", async (_input, context) => {
      context.logger.info("ready");
      await waitForAbort(context.signal);
      return {
        isOk: () => true,
        isErr: () => false,
        value: { data: "late success", blocks: [{ kind: "text", text: "SUCESSO TARDIO" }] },
      };
    }),
    // Ignores the signal for a long time: only a second SIGINT gets out.
    command("stubborn", "Ignores the abort signal", async (_input, context) => {
      context.logger.info("ready");
      await new Promise((resolve) => setTimeout(resolve, 20_000));
      return { isOk: () => true, isErr: () => false, value: { data: null } };
    }),
    // Blocks outside the vocabulary: the host must refuse to write them (REQ-PRES-03).
    command("bad-blocks", "Returns an unknown block", async () => ({
      isOk: () => true,
      isErr: () => false,
      value: { data: { n: 1 }, blocks: [{ kind: "banner", text: "x" }] },
    })),
    // Reports work through `ui`, and leaves the second handle open on purpose (REQ-PRES-08).
    command("work", "Reports progress", async (_input, context) => {
      const progress = context.ui.progress({ total: 10, label: "copiando" });
      for (let step = 0; step < 10; step += 1) progress.advance();
      progress.done();
      context.ui.spinner("sobrando");
      return {
        isOk: () => true,
        isErr: () => false,
        value: {
          data: { done: true },
          blocks: [{ kind: "status", level: "success", text: "pronto" }],
        },
      };
    }),
    // Only a view can run it (REQ-CMD-05).
    {
      path: ["probe", "view"],
      summary: "Interactive only",
      loadTui: async () => ({ View: () => null }),
    },
    command("throws", "Throws", async () => {
      throw new Error("segredo interno");
    }),
  ],
};
