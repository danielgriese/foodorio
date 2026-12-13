import { execFileSync } from "node:child_process";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { i18nFor } from "../../src/i18n/create-i18n";
import { formatMinutes } from "../../src/i18n/format";
import { languageFromAcceptLanguage, pickLanguage } from "../../src/i18n/pick-language";

describe("language of a request", () => {
  it("takes the member's setting first, then the cookie, then Accept-Language, then English", () => {
    expect(pickLanguage({ member: "de", cookie: "en", acceptLanguage: "en" })).toBe("de");
    expect(pickLanguage({ member: null, cookie: "de", acceptLanguage: "en" })).toBe("de");
    expect(pickLanguage({ cookie: undefined, acceptLanguage: "de-DE,de;q=0.9,en;q=0.8" })).toBe("de");
    expect(pickLanguage({})).toBe("en");
  });

  it("ignores values that are not an interface language", () => {
    expect(pickLanguage({ member: "it", cookie: "fr", acceptLanguage: "fr-FR,it;q=0.9" })).toBe("en");
  });

  it("reads Accept-Language by quality, not by position", () => {
    expect(languageFromAcceptLanguage("en;q=0.5, de;q=0.9")).toBe("de");
    expect(languageFromAcceptLanguage("fr, en-GB;q=0.8, de;q=0.7")).toBe("en");
    expect(languageFromAcceptLanguage("de;q=0, en")).toBe("en");
    expect(languageFromAcceptLanguage(null)).toBeNull();
  });
});

describe("interface texts", () => {
  it("gives plurals and placeholders through i18next", () => {
    expect(i18nFor("en").t("pendingDrafts", { ns: "nav", count: 1 })).toBe("1 Capture draft");
    expect(i18nFor("de").t("pendingDrafts", { ns: "nav", count: 3 })).toBe("3 Entwürfe");
  });

  it("formats durations in the interface language", () => {
    expect(formatMinutes(45, "en")).toBe("45 min");
    expect(formatMinutes(90, "en")).toBe("1 h 30 min");
    expect(formatMinutes(120, "de")).toBe("2 Std.");
    expect(formatMinutes(90, "de")).toBe("1 Std. 30 Min.");
  });

  it("has the same keys and placeholders in every language", () => {
    const script = path.join(import.meta.dirname, "..", "..", "scripts", "check-i18n.mjs");

    expect(execFileSync(process.execPath, [script], { encoding: "utf8" })).toContain("i18n check passed");
  });
});
