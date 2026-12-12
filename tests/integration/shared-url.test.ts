import { describe, expect, it } from "vitest";

import { parseAccessKey } from "../../src/access/parse-access-link";
import { extractFirstUrl, extractSharedUrl } from "../../src/capture/shared-url";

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
