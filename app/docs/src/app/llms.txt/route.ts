import { agentIndex } from "../../lib/agent-docs";

export const dynamic = "force-static";
export function GET() {
  return new Response(agentIndex(), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
