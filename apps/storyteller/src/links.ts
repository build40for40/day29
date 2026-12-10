/**
 * Reads web pages a founder points at, so "it's all on our site" can be an answer.
 * Plain fetch and a rough HTML to text pass: no Node imports, so a Worker can use it too.
 * It only reads public pages. Anything behind a login, and video (a Twitch stream, say), still has to be pasted in.
 */

const URL_PATTERN = /https?:\/\/[^\s<>"')\]]+/g;
export const MAX_LINKS = 3;
export const MAX_PAGE_CHARS = 30_000;

export function findLinks(text: string): string[] {
  return [...new Set((text.match(URL_PATTERN) ?? []).map((url) => url.replace(/[.,;:!?]+$/, "")))].slice(0, MAX_LINKS);
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", "#39": "'" };

/** Strips a page down to its readable text. Rough on purpose: Claude copes with the leftovers. */
export function pageText(html: string): string {
  return html
    .replace(/<(script|style|noscript|svg|template)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<\/(p|div|section|article|li|h[1-6]|tr|br)>|<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&(#39|[a-z]+);/gi, (match, name: string) => ENTITIES[name.toLowerCase()] ?? match)
    .replace(/[ \t]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim();
}

export interface LinkRead {
  url: string;
  /** The page's text, cut to MAX_PAGE_CHARS. Missing when the page couldn't be read. */
  text?: string;
  cut?: boolean;
  /** Why it couldn't be read, in plain words. */
  problem?: string;
}

export async function readLink(url: string, fetchFn: typeof fetch = fetch): Promise<LinkRead> {
  try {
    const response = await fetchFn(url, { headers: { accept: "text/html, text/plain;q=0.9, application/json;q=0.8" }, signal: AbortSignal.timeout(20_000) });
    if (!response.ok) return { url, problem: `it answered ${response.status}` };
    const type = response.headers.get("content-type") ?? "";
    if (!/text\/|json|xml/.test(type)) return { url, problem: `it's ${type || "not text"}, which I can't read` };
    const raw = await response.text();
    const text = /html/.test(type) ? pageText(raw) : raw.trim();
    if (text.length < 80) return { url, problem: "the page has almost no text without a browser" };
    return { url, text: text.slice(0, MAX_PAGE_CHARS), ...(text.length > MAX_PAGE_CHARS ? { cut: true } : {}) };
  } catch (error) {
    return { url, problem: error instanceof Error ? error.message : "it couldn't be reached" };
  }
}

/**
 * A link a public website may read for a stranger: https, an ordinary hostname, the default port, nobody's password in it.
 * Keeps a hosted chat from being pointed at local or private addresses.
 */
export function publicLink(url: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  const host = parsed.hostname.toLowerCase();
  if (parsed.protocol !== "https:" || parsed.port || parsed.username || parsed.password) return false;
  if (!host.includes(".") || host.startsWith("[") || /^[\d.]+$/.test(host)) return false;
  return !/(^|\.)(localhost|local|internal|test|invalid|home|lan|corp|arpa)$/.test(host);
}

export interface LinkLimits {
  /** How many links to read from one message. */
  maxLinks?: number;
  /** How much of each page to keep. */
  maxChars?: number;
  /** Return false to leave a link unread. A hosted chat passes publicLink. */
  allow?: (url: string) => boolean;
}

/** The founder's message with the text of any links in it attached, plus a line per link for the terminal. */
export async function withLinks(message: string, fetchFn: typeof fetch = fetch, limits: LinkLimits = {}): Promise<{ text: string; notes: string[] }> {
  const { maxLinks = MAX_LINKS, maxChars = MAX_PAGE_CHARS, allow = () => true } = limits;
  const reads = await Promise.all(
    findLinks(message)
      .slice(0, maxLinks)
      .map(async (url): Promise<LinkRead> => {
        if (!allow(url)) return { url, problem: "it isn't a public https page" };
        const read = await readLink(url, fetchFn);
        return read.text && read.text.length > maxChars ? { url, text: read.text.slice(0, maxChars), cut: true } : read;
      }),
  );
  if (!reads.length) return { text: message, notes: [] };
  const blocks = reads.map((read) =>
    read.text
      ? `<page url="${read.url}"${read.cut ? ' cut="true"' : ""}>\n${read.text}\n</page>`
      : `<page url="${read.url}" unread="true">Couldn't be read: ${read.problem}.</page>`,
  );
  const notes = reads.map((read) => (read.text ? `Read ${read.url} (${read.text.length.toLocaleString("en-GB")} characters${read.cut ? ", cut short" : ""})` : `Couldn't read ${read.url}: ${read.problem}`));
  return { text: `${message}\n\n${blocks.join("\n\n")}`, notes };
}
