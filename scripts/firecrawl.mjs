/**
 * Minimal client for the local firecrawl-local HTTP API.
 *
 * The server is the `firecrawl-local serve` process on 127.0.0.1:3002
 * (Firecrawl v2 API, no key). It is maintainer-run infrastructure, not CI:
 * when it is not running, every function here fails with the named
 * FirecrawlDownError and the caller must write nothing.
 *
 * This module is plain Node (.mjs) and never imports src/ TypeScript.
 * Tests inject a fake `fetchImpl`; live runs use the global fetch.
 */

export class FirecrawlDownError extends Error {
  constructor(message, options = {}) {
    super(message);
    this.name = 'FirecrawlDownError';
    if (options.cause !== undefined) this.cause = options.cause;
  }
}

export const FIRECRAWL_BASE_URL = 'http://127.0.0.1:3002';

/** How long one HTTP call may take, and how long a crawl may be polled. */
export const DEFAULT_TIMEOUT_MS = 30000;
export const DEFAULT_CRAWL_POLL_MS = 2000;
export const DEFAULT_CRAWL_MAX_POLLS = 90;

/**
 * @param {object} [opts]
 * @param {string} [opts.baseUrl] - default http://127.0.0.1:3002
 * @param {Function} [opts.fetchImpl] - fetch-compatible function (injectable for tests)
 * @param {number} [opts.timeoutMs]
 * @param {number} [opts.crawlPollMs]
 * @param {number} [opts.crawlMaxPolls]
 * @param {Function} [opts.sleep] - injectable sleep (tests pass a no-op)
 */
export function createFirecrawlClient(opts = {}) {
  const {
    baseUrl = FIRECRAWL_BASE_URL,
    fetchImpl = globalThis.fetch,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    crawlPollMs = DEFAULT_CRAWL_POLL_MS,
    crawlMaxPolls = DEFAULT_CRAWL_MAX_POLLS,
    sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  } = opts;

  async function request(path, body) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchImpl(`${baseUrl}${path}`, {
        method: body === undefined ? 'GET' : 'POST',
        headers: { 'content-type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new FirecrawlDownError(
          `firecrawl-local server returned HTTP ${res.status} for ${path} — ` +
            `is the server running? Start it with \`firecrawl-local serve\` and retry; nothing was written.`,
        );
      }
      return await res.json();
    } catch (err) {
      if (err instanceof FirecrawlDownError) throw err;
      throw new FirecrawlDownError(
        `firecrawl-local server at ${baseUrl} is not reachable (${err.message}) — ` +
          `start it with \`firecrawl-local serve\` and retry; nothing was written.`,
        { cause: err },
      );
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    /** True when the server answers /health; false (never throws) when it is down. */
    async health() {
      try {
        const data = await request('/health');
        return data && data.status === 'ok';
      } catch {
        return false;
      }
    },

    /**
     * Scrape one URL to Markdown.
     * @returns {{ markdown: string, links: string[] } | null} null when the
     *   server reports success:false for this URL (recorded by the caller).
     */
    async scrape(url) {
      const data = await request('/v2/scrape', { url, formats: ['markdown'] });
      if (!data || data.success === false) return null;
      const payload = data.data ?? data;
      return {
        markdown: typeof payload.markdown === 'string' ? payload.markdown : '',
        links: Array.isArray(payload.links) ? payload.links : [],
      };
    },

    /** List the URLs under a page. Returns an array of URL strings. */
    async map(url) {
      const data = await request('/v2/map', { url });
      if (!data || data.success === false) return [];
      const links = Array.isArray(data.links) ? data.links : [];
      // The API returns links as strings or as { url } objects depending
      // on the route — normalise to plain strings either way.
      return links
        .map((l) => (typeof l === 'string' ? l : l && typeof l.url === 'string' ? l.url : null))
        .filter((l) => typeof l === 'string' && l.length > 0);
    },

    /**
     * Crawl a URL and poll until it completes.
     * @returns {{ url: string, markdown: string }[]} one entry per crawled page.
     */
    async crawl(url, { limit = 50 } = {}) {
      const started = await request('/v2/crawl', { url, limit });
      const id = started && (started.id ?? started.jobId);
      if (!id) {
        throw new FirecrawlDownError(
          `firecrawl-local crawl of ${url} returned no job id — server response was not usable; nothing was written.`,
        );
      }
      for (let attempt = 0; attempt < crawlMaxPolls; attempt += 1) {
        const status = await request(`/v2/crawl/${id}`);
        const state = status && (status.status ?? status.state);
        if (state === 'completed' || state === 'done') {
          const pages = status.data ?? [];
          return pages.map((p) => ({
            url: p.url ?? p.sourceURL ?? '',
            markdown: typeof p.markdown === 'string' ? p.markdown : '',
          }));
        }
        if (state === 'failed' || state === 'error') {
          throw new FirecrawlDownError(
            `firecrawl-local crawl of ${url} failed on the server (job ${id}); nothing was written.`,
          );
        }
        await sleep(crawlPollMs);
      }
      throw new FirecrawlDownError(
        `firecrawl-local crawl of ${url} did not complete after ${crawlMaxPolls} polls; nothing was written.`,
      );
    },
  };
}
