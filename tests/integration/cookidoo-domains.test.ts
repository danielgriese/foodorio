import { describe, expect, it } from "vitest";

import { cookidooAdapter } from "../../src/extraction/adapters/cookidoo";
import { openSourceLabel } from "../../src/components/source-attribution";
import { sourcePlatform } from "../../src/recipes/source-platform";
import { normalizeSourceUrl } from "../../src/sources/source-url";

const HOSTS = [
  "cookidoo.be",
  "cookidoo.de",
  "cookidoo.at",
  "cookidoo.ch",
  "cookidoo.co.uk",
  "cookidoo.international",
  "cookidoo.com.au",
];
const LOCALES = ["nl-BE", "fr-BE", "de-DE", "de-AT", "de-CH", "en-GB", "en"];

describe("Cookidoo country domains", () => {
  for (const host of HOSTS) {
    for (const www of ["", "www."]) {
      const url = `https://${www}${host}/recipes/recipe/${host.endsWith(".be") ? "nl-BE" : "en-GB"}/r123456`;

      it(`treats ${url} as Cookidoo`, () => {
        const normalizedUrl = normalizeSourceUrl(url);
        expect(cookidooAdapter.matches({ kind: "url", url, normalizedUrl })).toBe(true);
        expect(sourcePlatform(normalizedUrl)).toEqual({ value: "cookidoo", label: "Cookidoo" });
        expect(openSourceLabel({ normalizedUrl } as never, "en")).toBe("Open in Cookidoo");
      });
    }
  }

  it("matches every locale segment of the Recipe path", () => {
    for (const locale of LOCALES) {
      const url = `https://cookidoo.be/recipes/recipe/${locale}/r39178`;
      expect(cookidooAdapter.matches({ kind: "url", url, normalizedUrl: url })).toBe(true);
    }
  });

  it("matches a page the member's browser loaded", () => {
    const url = "https://cookidoo.de/recipes/recipe/de-DE/r919122";
    expect(cookidooAdapter.matches({ kind: "page", url, normalizedUrl: url, html: "<p/>" })).toBe(true);
  });

  it("does not match other pages or look-alike hosts", () => {
    for (const url of [
      "https://cookidoo.de/search/de-DE?query=pesto",
      "https://cookidoo.de/recipes/collection/de-DE/p1",
      "https://notcookidoo.de/recipes/recipe/de-DE/r1",
      "https://example.com/recipes/recipe/de-DE/r1",
    ]) {
      expect(cookidooAdapter.matches({ kind: "url", url, normalizedUrl: url })).toBe(false);
    }
  });

  it("keeps the same Recipe on two country domains as two different Sources", () => {
    const be = normalizeSourceUrl("https://cookidoo.be/recipes/recipe/nl-BE/r39178");
    const de = normalizeSourceUrl("https://cookidoo.de/recipes/recipe/de-DE/r39178");
    const fr = normalizeSourceUrl("https://cookidoo.be/recipes/recipe/fr-BE/r39178");
    expect(new Set([be, de, fr]).size).toBe(3);
  });
});
