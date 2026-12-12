/** Returns an authorization value only for an exact policy audience. */
export const authorizationForAudience = (
  url: string,
  audiences: readonly string[],
  accessToken: string,
): string | null => {
  if (!URL.canParse(url)) return null;
  const parsed = new URL(url);
  if (
    (parsed.protocol !== "https:" && parsed.protocol !== "http:") ||
    !audiences.includes(parsed.host)
  )
    return null;
  return `Bearer ${accessToken}`;
};
