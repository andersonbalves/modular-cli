import type { CallbackListener } from "../../../application/auth/login/login.flow.js";

export const listenForAuthCallback = async (timeoutMs = 120_000): Promise<CallbackListener> => {
  const { createServer } = await import("node:http");
  let resolveCallback: (value: { state: string | null; code: string | null }) => void = () => {};
  const callback = new Promise<{ state: string | null; code: string | null }>((resolve) => {
    resolveCallback = resolve;
  });
  const server = createServer((request, response) => {
    const url = new URL(request.url ?? "/", "http://127.0.0.1");
    if (url.pathname !== "/callback") {
      response.writeHead(404).end();
      return;
    }
    response
      .writeHead(200, { "content-type": "text/html; charset=utf-8" })
      .end("<p>Você já pode voltar ao terminal.</p>");
    resolveCallback({ state: url.searchParams.get("state"), code: url.searchParams.get("code") });
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  if (address === null || typeof address === "string") throw new Error("Invalid listener address");
  return {
    redirectUri: `http://127.0.0.1:${address.port}/callback`,
    wait: async (signal) => {
      if (signal.aborted) throw new Error("cancelled");
      let timer: ReturnType<typeof setTimeout> | undefined;
      let abort: (() => void) | undefined;
      try {
        return await Promise.race([
          callback,
          new Promise<never>((_, reject) => {
            timer = setTimeout(() => reject(new Error("timeout")), timeoutMs);
            abort = () => reject(new Error("cancelled"));
            signal.addEventListener("abort", abort, { once: true });
          }),
        ]);
      } finally {
        if (timer !== undefined) clearTimeout(timer);
        if (abort !== undefined) signal.removeEventListener("abort", abort);
      }
    },
    close: () =>
      new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      ),
  };
};
