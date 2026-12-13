import { describe, expect, it } from "vitest";

import { parseAccessKey } from "../../src/access/parse-access-link";
import {
  extractFirstUrl,
  extractLinkFromText,
  extractSharedUrl,
  requireLinkFromText,
} from "../../src/capture/shared-url";

describe("extractFirstUrl", () => {
  it("finds a link inside a sentence", () => {
    expect(extractFirstUrl("Look https://www.instagram.com/p/CQG4gZxMzzO/")).toBe(
      "https://www.instagram.com/p/CQG4gZxMzzO/",
    );
  });

  it("drops trailing sentence punctuation and brackets", () => {
    expect(extractFirstUrl("see (https://example.com/a?b=1).")).toBe("https://example.com/a?b=1");
    expect(extractFirstUrl("go to https://example.com/x, then")).toBe("https://example.com/x");
  });

  it("returns the first of several links", () => {
    expect(extractFirstUrl("http://a.test/1 https://b.test/2")).toBe("http://a.test/1");
  });

  it("ignores non-http schemes, empty input and text without links", () => {
    expect(extractFirstUrl("javascript:alert(1) ftp://x.test file:///etc/passwd")).toBeNull();
    expect(extractFirstUrl("")).toBeNull();
    expect(extractFirstUrl(null)).toBeNull();
    expect(extractFirstUrl("no link here, example.com")).toBeNull();
  });

  it("rejects links over the length cap and skips to a valid one", () => {
    const long = `https://example.com/${"a".repeat(2000)}`;
    expect(extractFirstUrl(long)).toBeNull();
    expect(extractFirstUrl(`${long} https://ok.test/`)).toBe("https://ok.test/");
  });

  it("rejects an unparsable http link", () => {
    expect(extractFirstUrl("http://")).toBeNull();
  });
});

describe("extractFirstUrl hardening", () => {
  it("stops at angle brackets and quotes", () => {
    expect(extractFirstUrl("<https://a.test/x>")).toBe("https://a.test/x");
    expect(extractFirstUrl('"https://a.test/x"')).toBe("https://a.test/x");
    expect(extractFirstUrl("\u201chttps://a.test/x\u201d")).toBe("https://a.test/x");
    expect(extractFirstUrl("\u00abhttps://a.test/x\u00bb")).toBe("https://a.test/x");
  });

  it("drops trailing punctuation and ellipsis, keeps balanced parentheses", () => {
    expect(extractFirstUrl("(see https://a.test/x).")).toBe("https://a.test/x");
    expect(extractFirstUrl("https://a.test/x!?")).toBe("https://a.test/x");
    expect(extractFirstUrl("https://a.test/x\u2026")).toBe("https://a.test/x");
    expect(extractFirstUrl("[https://a.test/x]")).toBe("https://a.test/x");
    expect(extractFirstUrl("https://en.wikipedia.org/wiki/Pasta_(food)")).toBe(
      "https://en.wikipedia.org/wiki/Pasta_(food)",
    );
    expect(extractFirstUrl("(https://en.wikipedia.org/wiki/Pasta_(food)).")).toBe(
      "https://en.wikipedia.org/wiki/Pasta_(food)",
    );
  });

  it("ends the link at a line break", () => {
    expect(extractFirstUrl("https://a.test/x\nSent from my phone")).toBe("https://a.test/x");
    expect(extractFirstUrl("https://a.test/x\r\nhttps://b.test/y")).toBe("https://a.test/x");
  });

  it("keeps tracking parameters and fragments as typed", () => {
    expect(extractFirstUrl("go https://a.test/x?utm_source=ig&igsh=abc#top now")).toBe(
      "https://a.test/x?utm_source=ig&igsh=abc#top",
    );
  });
});

describe("extractLinkFromText", () => {
  it("finds the Cookidoo link in a share sentence in any language", () => {
    expect(
      extractLinkFromText(
        "Hey, look at this recipe from Cookidoo: Basilicumpesto https://cookidoo.be/recipes/recipe/nl-BE/r39178",
      ),
    ).toBe("https://cookidoo.be/recipes/recipe/nl-BE/r39178");
    expect(
      extractLinkFromText(
        "Schau dir dieses Rezept an: Dein Hauptgericht\nhttps://cookidoo.de/recipes/recipe/de-DE/r919122\nViel Spass!",
      ),
    ).toBe("https://cookidoo.de/recipes/recipe/de-DE/r919122");
  });

  it("takes the first http(s) link when there are several", () => {
    expect(extractLinkFromText("https://a.test/1 and https://cookidoo.de/recipes/recipe/de-DE/r1")).toBe(
      "https://a.test/1",
    );
  });

  it("accepts a bare domain path only when the text has no http(s) link", () => {
    expect(extractLinkFromText("cookidoo.de/recipes/recipe/de-DE/r59322")).toBe(
      "https://cookidoo.de/recipes/recipe/de-DE/r59322",
    );
    expect(extractLinkFromText("Try www.example.com/pasta/best. Yum")).toBe(
      "https://www.example.com/pasta/best",
    );
    expect(extractLinkFromText("cookidoo.de/recipes/r1 and https://b.test/2")).toBe(
      "https://b.test/2",
    );
    expect(extractLinkFromText("example.com")).toBeNull();
    expect(extractLinkFromText("mail me@example.com/x")).toBeNull();
    expect(extractLinkFromText("javascript:alert(1)")).toBeNull();
  });

  it("returns null when an http(s) link is present but unusable", () => {
    expect(extractLinkFromText("http:// cookidoo.de/recipes/recipe/de-DE/r1")).toBeNull();
  });

  it("requireLinkFromText throws the friendly message", () => {
    expect(requireLinkFromText(" Look https://a.test/x. ")).toBe("https://a.test/x");
    expect(() => requireLinkFromText("just words")).toThrow(/found no link/);
    expect(() => requireLinkFromText("")).toThrow(/found no link/);
  });
});

describe("extractSharedUrl", () => {
  it("prefers url, then text, then title", () => {
    expect(extractSharedUrl({ url: "https://a.test/", text: "https://b.test/" })).toBe(
      "https://a.test/",
    );
    expect(extractSharedUrl({ url: "", text: "Look https://b.test/", title: "https://c.test/" })).toBe(
      "https://b.test/",
    );
    expect(extractSharedUrl({ title: "Wow https://c.test/" })).toBe("https://c.test/");
    expect(extractSharedUrl({ text: "nothing" })).toBeNull();
  });
});

describe("parseAccessKey", () => {
  const key = "a1b2c3d4e5f60718293a4b5c6d7e8f90";

  it("accepts a full link, a link with extras, and a bare key", () => {
    expect(parseAccessKey(`https://foodorio.vercel.app/enter/${key}`)).toBe(key);
    expect(parseAccessKey(`  https://x.test/enter/${key}?a=1#b \n`)).toBe(key);
    expect(parseAccessKey(key)).toBe(key);
  });

  it("rejects empty, short, and malformed input", () => {
    expect(parseAccessKey("")).toBeNull();
    expect(parseAccessKey("abc")).toBeNull();
    expect(parseAccessKey("hello world, this is not a key")).toBeNull();
    expect(parseAccessKey("https://x.test/enter/")).toBeNull();
  });
});
