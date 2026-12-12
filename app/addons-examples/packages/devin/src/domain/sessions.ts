export interface DevinSession {
  readonly id: string;
  readonly status: string;
  readonly title: string;
}

export const DEFAULT_DEVIN_BASE_URL = "https://api.devin.ai";

export const normalizeBaseUrl = (raw: unknown): string => {
  if (typeof raw !== "string" || raw.trim() === "") return DEFAULT_DEVIN_BASE_URL;
  return raw.trim().replace(/\/$/, "");
};

export const decodeSessions = (raw: unknown): readonly DevinSession[] => {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item): DevinSession[] => {
    if (typeof item !== "object" || item === null) return [];
    const rec = item as Record<string, unknown>;
    if (typeof rec["id"] !== "string" || typeof rec["status"] !== "string") return [];
    return [
      {
        id: rec["id"],
        status: rec["status"],
        title: typeof rec["title"] === "string" ? rec["title"] : rec["id"],
      },
    ];
  });
};
