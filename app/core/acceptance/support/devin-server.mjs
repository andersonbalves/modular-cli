import { createServer } from "node:http";
import { createDevinHandler } from "./devin-stub.mjs";

const handler = createDevinHandler({
  issuer: process.env.DEVIN_ISSUER ?? "http://localhost:58085/default",
  jwksUrl: process.env.DEVIN_JWKS_URL ?? "http://localhost:58085/default/jwks",
});
createServer(async (request, response) => {
  const result = await handler(
    new Request(`http://localhost${request.url}`, {
      method: request.method,
      headers: request.headers,
    }),
  );
  response.writeHead(result.status, Object.fromEntries(result.headers));
  response.end(Buffer.from(await result.arrayBuffer()));
}).listen(Number(process.env.PORT ?? 8086), "0.0.0.0");
