import { agentProfile, agentProfiles, type AgentProfile } from "../../../lib/agent-docs";

export const dynamic = "force-static";
export function generateStaticParams() {
  return agentProfiles.map((profile) => ({ profile: `${profile}.txt` }));
}
export async function GET(_request: Request, { params }: { params: Promise<{ profile: string }> }) {
  const name = (await params).profile.replace(/\.txt$/, "") as AgentProfile;
  if (!agentProfiles.includes(name)) return new Response("Not found", { status: 404 });
  return new Response(await agentProfile(name), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
