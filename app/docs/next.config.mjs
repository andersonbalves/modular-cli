import { createMDX } from "fumadocs-mdx/next";

const withMDX = createMDX();
const basePath = process.env.DOCS_BASE_PATH || "";
export default withMDX({
  output: "export",
  agentRules: false,
  experimental: { agentUpgrade: false },
  trailingSlash: true,
  basePath,
  // Client components need the prefix for the search index and the plain TypeDoc pages.
  env: { DOCS_BASE_PATH: basePath },
});
