import { createMDX } from "fumadocs-mdx/next";

const withMDX = createMDX();
export default withMDX({
  output: "export",
  agentRules: false,
  experimental: { agentUpgrade: false },
  trailingSlash: true,
  basePath: process.env.DOCS_BASE_PATH || "",
});
