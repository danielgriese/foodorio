import { describe, expect, it } from "vitest";

import { shareMethodNotAllowed, SHARE_MESSAGES } from "../../src/capture/share-endpoint";
import { i18nFor } from "../../src/i18n/create-i18n";
import deServer from "../../src/i18n/locales/de/server.json";
import enServer from "../../src/i18n/locales/en/server.json";
import {
  matchServerMessage,
  memberMessage,
  translateServerMessage,
  type ServerMessageKey,
} from "../../src/i18n/server-messages";

type Tree = { [name: string]: string | Tree };

function flatten(tree: Tree, prefix = ""): [string, string][] {
  return Object.entries(tree).flatMap(([name, value]) =>
    typeof value === "string"
      ? [[`${prefix}${name}`, value] as [string, string]]
      : flatten(value, `${prefix}${name}.`),
  );
}

const english = flatten(enServer as Tree);
const german = new Map(flatten(deServer as Tree));
const PLACEHOLDER = /\{\{\s*([\w.]+)\s*\}\}/g;

/** Two sets of values a placeholder can hold, to catch a pattern that only fits one. */
const SAMPLES: Record<string, string>[] = [
  {
    max: "30",
    taken: "2",
    status: "403",
    number: "3",
    site: "plantkitchen.example",
    handle: "plantkitchen",
    dishName: "Miso butter cod",
    name: "Anna",
    title: "Lemon orzo",
  },
  {
    max: "6",
    taken: "11",
    status: "404",
    number: "12",
    site: "the-cook.co.uk",
    handle: "finn.cooks_2",
    dishName: 'One-pot "lazy" lasagne. With sauce',
    name: "IMG 0042.heic",
    title: "Pasta: quick. And easy",
  },
];

function placeholders(text: string): string[] {
  return [...text.matchAll(PLACEHOLDER)].map((match) => match[1]);
}

describe("server messages", () => {
  it("holds texts to check", () => {
    expect(english.length).toBeGreaterThan(100);
  });

  it("has no plural keys", () => {
    expect(english.map(([key]) => key).filter((key) => /_(zero|one|two|few|many|other)$/.test(key))).toEqual([]);
  });

  it("has no two keys with the same English text", () => {
    const seen = new Map<string, string>();
    const twice: string[] = [];
    for (const [key, text] of english) {
      const first = seen.get(text);
      if (first) {
        twice.push(`${first} = ${key}`);
      }
      seen.set(text, key);
    }
    expect(twice).toEqual([]);
  });

  it("has no text that is only placeholders", () => {
    const empty = english
      .filter(([, text]) => text.replace(PLACEHOLDER, "").trim().length < 8)
      .map(([key]) => key);
    expect(empty).toEqual([]);
  });

  it("has a sample value for every placeholder", () => {
    const missing = english
      .flatMap(([, text]) => placeholders(text))
      .filter((name) => SAMPLES.some((sample) => !(name in sample)));
    expect(missing).toEqual([]);
  });

  it("maps every English text back to its own key and values", () => {
    const wrong: string[] = [];

    for (const [key, template] of english) {
      const names = placeholders(template);

      for (const sample of SAMPLES) {
        const params = Object.fromEntries(names.map((name) => [name, sample[name]]));
        const text = memberMessage(key as ServerMessageKey, params);
        const found = matchServerMessage(text);

        if (found?.key !== key || JSON.stringify(found.params) !== JSON.stringify(params)) {
          wrong.push(`${key}: "${text}" → ${JSON.stringify(found)}`);
        }
      }
    }

    expect(wrong).toEqual([]);
  });

  it("has the same keys and placeholders in German", () => {
    const differences = english
      .filter(([key, text]) => {
        const translation = german.get(key);
        return (
          translation === undefined ||
          placeholders(translation).sort().join() !== placeholders(text).sort().join()
        );
      })
      .map(([key]) => key);

    expect(differences).toEqual([]);
    expect(german.size).toBe(english.length);
  });

  it("gives the German text of an English message", () => {
    const de = i18nFor("de");

    expect(translateServerMessage(memberMessage("folders.nameMissing"), de)).toBe(
      "Gib dem Ordner einen Namen.",
    );
    expect(
      translateServerMessage(memberMessage("household.alreadyMember", { name: "Anna" }), de),
    ).toBe("Anna ist schon Haushaltsmitglied.");
    expect(
      translateServerMessage(
        memberMessage("linkSearch.notFoundDish", { site: "a.example", dishName: "Lemon orzo" }),
        de,
      ),
    ).toBe(
      "Foodorio hat auf a.example gesucht, aber kein Rezept gefunden, das zu „Lemon orzo“ passt. Gib den Rezeptlink ein, wenn du ihn findest, oder speichere es als Link.",
    );
    // Surrounding white space does not hide a known text.
    expect(translateServerMessage(` ${memberMessage("cooking.undoUnavailable")}\n`, de)).toBe(
      "Dieses Kochen lässt sich nicht mehr rückgängig machen.",
    );
  });

  it("keeps the English text in English", () => {
    const text = memberMessage("capture.photosTooMany", { max: 8 });

    expect(text).toBe("Add at most 8 photos per recipe.");
    expect(translateServerMessage(text, i18nFor("en"))).toBe(text);
  });

  it("gives an unknown text back unchanged", () => {
    const text = "The model wrote this warning about 2 tbsp of oil.";

    expect(matchServerMessage(text)).toBeNull();
    expect(translateServerMessage(text, i18nFor("de"))).toBe(text);
  });

  it("knows the text the Capture workflow writes out itself", () => {
    // src/workflows/capture-extraction.ts cannot import the catalog.
    expect(matchServerMessage("The Source could not be reached. Retry later.")?.key).toBe(
      "capture.sourceUnreachable",
    );
  });

  it("answers the iPhone Shortcut in the language of the request", async () => {
    const ask = (acceptLanguage?: string) =>
      shareMethodNotAllowed(
        new Request("https://foodorio.example/api/captures/share", {
          headers: acceptLanguage ? { "accept-language": acceptLanguage } : {},
        }),
      ).json();

    expect((await ask()).message).toBe(SHARE_MESSAGES.methodNotAllowed);
    expect((await ask("de-DE,de;q=0.9,en;q=0.8")).message).toBe(
      "Sende den Link mit POST. Siehe Haushalt → Vom iPhone teilen.",
    );
    expect((await shareMethodNotAllowed().json()).message).toBe(SHARE_MESSAGES.methodNotAllowed);
  });
});
