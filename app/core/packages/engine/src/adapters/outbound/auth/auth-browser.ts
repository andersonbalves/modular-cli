export interface BrowserPort {
  open(url: string, signal: AbortSignal): Promise<void>;
}

export const createOpenBrowser = (write: (text: string) => void): BrowserPort => ({
  async open(url) {
    write(`${url}\n`);
  },
});

export const createHeadlessBrowser = (fetcher: typeof fetch = fetch): BrowserPort => ({
  async open(url, signal) {
    let next = url;
    for (let redirects = 0; redirects < 20; redirects++) {
      const response = await fetcher(next, { redirect: "manual", signal });
      if (response.status < 300 || response.status >= 400) {
        if (!response.ok) throw new Error("Authorization request failed");
        return;
      }
      const location = response.headers.get("location");
      if (!location) throw new Error("Authorization redirect has no location");
      next = new URL(location, next).href;
    }
    throw new Error("Too many authorization redirects");
  },
});
