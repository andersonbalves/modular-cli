import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, resolve, sep } from "node:path";

const root = resolve(import.meta.dirname, "../out");
let config;
try {
  config = JSON.parse(await readFile(join(root, ".docs-build.json"), "utf8"));
} catch {
  console.error("Nenhuma exportação completa encontrada. Execute task docs:build.");
  process.exit(1);
}
const base = config.basePath;
if (
  typeof base !== "string" ||
  (base !== "" && !/^\/[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*$/.test(base))
)
  throw new Error("invalid export base path");
const port = Number(process.env.DOCS_PORT ?? 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("DOCS_PORT inválida");
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".gif": "image/gif",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
};
createServer(async (request, response) => {
  try {
    const path = decodeURIComponent(new URL(request.url ?? "/", "http://localhost").pathname);
    if (base && path !== base && !path.startsWith(`${base}/`)) {
      response.writeHead(404).end();
      return;
    }
    const relative = path.slice(base.length).replace(/^\/+/, "");
    let file = resolve(root, relative);
    if (file !== root && !file.startsWith(root + sep)) {
      response.writeHead(403).end();
      return;
    }
    const info = await stat(file);
    if (info.isDirectory()) file = join(file, "index.html");
    const data = await readFile(file);
    response.writeHead(200, {
      "content-type": types[extname(file)] ?? "application/octet-stream",
      "x-content-type-options": "nosniff",
    });
    response.end(request.method === "HEAD" ? undefined : data);
  } catch {
    response.writeHead(404).end("Não encontrado");
  }
}).listen(port, "127.0.0.1", () =>
  console.log(`Documentação disponível em http://127.0.0.1:${port}${base}/`),
);
