import { describe, expect, it } from "vitest";
import { findLinks, pageText, publicLink, withLinks } from "./links.ts";

const page = (body: string, type = "text/html; charset=utf-8", status = 200) => async () => new Response(body, { status, headers: { "content-type": type } });

describe("links", () => {
  it("finds links and drops trailing punctuation and repeats", () => {
    expect(findLinks("See https://example.com/a, and https://example.com/a. Also (https://example.com/b)")).toEqual(["https://example.com/a", "https://example.com/b"]);
  });

  it("turns a page into its text", () => {
    expect(pageText("<html><style>p{}</style><h1>Teapot Labs</h1><script>alert(1)</script><p>Tea &amp; texts</p></html>")).toBe("Teapot Labs\nTea & texts");
  });

  it("attaches what a link says to the message", async () => {
    const body = `<p>${"Teapot Labs (fake) makes a teapot that texts you when the tea is brewed. ".repeat(3)}</p>`;
    const { text, notes } = await withLinks("It's all at https://example.com/about", page(body) as typeof fetch);
    expect(text).toContain('<page url="https://example.com/about">\nTeapot Labs (fake) makes a teapot');
    expect(notes[0]).toMatch(/^Read https:\/\/example\.com\/about/);
  });

  it("says so when a page can't be read", async () => {
    const { text, notes } = await withLinks("Watch https://example.com/video", page("", "video/mp4") as typeof fetch);
    expect(text).toContain('unread="true"');
    expect(notes[0]).toMatch(/^Couldn't read/);
    expect((await withLinks("no links here")).notes).toEqual([]);
  });

  it("only lets a hosted chat read public https pages", () => {
    expect(publicLink("https://example.com/about")).toBe(true);
    for (const url of ["http://example.com", "https://localhost/x", "https://127.0.0.1/", "https://[::1]/", "https://intranet/", "https://teapot.internal/", "https://example.com:8443/", "https://me:pw@example.com/", "nonsense"]) {
      expect(publicLink(url), url).toBe(false);
    }
  });

  it("keeps to the limits a hosted chat sets", async () => {
    const long = `<p>${"tea ".repeat(200)}</p>`;
    const { text, notes } = await withLinks("https://example.com/a and https://example.com/b and https://localhost/c", page(long), { maxLinks: 1, maxChars: 100, allow: publicLink });
    expect(notes).toEqual(["Read https://example.com/a (100 characters, cut short)"]);
    expect(text).not.toContain("example.com/b\"");
  });

  it("leaves a link it isn't allowed to read", async () => {
    const { notes } = await withLinks("see https://localhost/secret", page("<p>nope</p>"), { allow: publicLink });
    expect(notes).toEqual(["Couldn't read https://localhost/secret: it isn't a public https page"]);
  });
});
