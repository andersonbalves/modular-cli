/** Binds `listTools` and `callTool` to the MCP `tools/list` and `tools/call` requests. */
import { Server } from "@modelcontextprotocol/server";
import { callTool, listTools, type McpDeps } from "./call.ts";

export const createMcpServer = (deps: McpDeps): Server => {
  const server = new Server(
    { name: "modular-cli-experimental", version: "0.0.0" },
    { capabilities: { tools: {} } },
  );
  server.setRequestHandler("tools/list", async () => ({
    tools: (await listTools(deps)).map((tool) => ({ ...tool }) as never),
  }));
  server.setRequestHandler("tools/call", async (request) => {
    const result = await callTool(deps, request.params.name, request.params.arguments);
    return "ok" in result
      ? {
          content: [{ type: "text" as const, text: JSON.stringify(result.ok) }],
          structuredContent: result.ok as Record<string, unknown>,
        }
      : {
          content: [{ type: "text" as const, text: JSON.stringify(result) }],
          isError: true,
        };
  });
  return server;
};
