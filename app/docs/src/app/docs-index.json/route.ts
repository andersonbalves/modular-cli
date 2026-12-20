import { agentCatalog } from "../../lib/agent-docs";

export const dynamic = "force-static";
export function GET() {
  return Response.json(agentCatalog());
}
