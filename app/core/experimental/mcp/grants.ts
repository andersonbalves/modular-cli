/**
 * The prototype's own permission: `{ "version": 1, "tools": [...] }`. Host queries carry no addon
 * Grant, so this file is the opt-in for each tool. Anything but that exact shape grants nothing.
 */
export const decodeGrants = (text: string | undefined): readonly string[] => {
  let raw: unknown;
  try {
    raw = JSON.parse(text ?? "");
  } catch {
    return [];
  }
  if (typeof raw !== "object" || raw === null) return [];
  const { version, tools, ...rest } = raw as Record<string, unknown>;
  return version === 1 &&
    Object.keys(rest).length === 0 &&
    Array.isArray(tools) &&
    tools.every((tool) => typeof tool === "string")
    ? tools
    : [];
};
