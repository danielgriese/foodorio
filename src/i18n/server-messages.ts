/**
 * Messages the server sends to a Household member: failure messages of
 * mutations, and warnings a Capture stores on its draft.
 *
 * The server writes them in English, from ./locales/en/server.json:
 * `memberMessage("folders.nameMissing")`. Much server code has no request
 * (a Capture workflow runs after the member left), and a stored warning
 * must read right for both members of a Household, so the server never
 * picks a language. The interface translates at display instead:
 * `translateServerMessage` finds the key of an English text, fills the
 * placeholders, and gives the text in the interface language. A text that
 * matches no key shows unchanged.
 *
 * Rules for ./locales/<language>/server.json:
 * - no plural keys (a text must map back to exactly one key);
 * - a placeholder never stands at the very start next to another one.
 */
import type { i18n } from "i18next";

import { i18nFor } from "./create-i18n";
import enServer from "./locales/en/server.json";

type Tree = { [key: string]: string | Tree };

function flatten(tree: Tree, prefix = ""): [string, string][] {
  return Object.entries(tree).flatMap(([name, value]) =>
    typeof value === "string"
      ? [[`${prefix}${name}`, value] as [string, string]]
      : flatten(value, `${prefix}${name}.`),
  );
}

type Pattern = { key: string; names: string[]; expression: RegExp };

const PLACEHOLDER = /\{\{\s*([\w.]+)\s*\}\}/g;
const exact = new Map<string, string>();
const patterns: Pattern[] = [];

for (const [key, template] of flatten(enServer as Tree)) {
  const names = [...template.matchAll(PLACEHOLDER)].map((match) => match[1]);

  if (names.length === 0) {
    exact.set(template, key);
    continue;
  }

  const source = template
    .split(PLACEHOLDER)
    // split() with one capture group: literal, name, literal, name, …
    .map((part, index) =>
      index % 2 === 0 ? part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") : "([\\s\\S]+?)",
    )
    .join("");
  patterns.push({ key, names, expression: new RegExp(`^${source}$`) });
}

type LeafKeys<T, Prefix extends string = ""> = {
  [Name in keyof T & string]: T[Name] extends string
    ? `${Prefix}${Name}`
    : LeafKeys<T[Name], `${Prefix}${Name}.`>;
}[keyof T & string];

/** A dotted key of ./locales/en/server.json. */
export type ServerMessageKey = LeafKeys<typeof enServer>;

/** The English text of a server message, for the server to throw or store. */
export function memberMessage(
  key: ServerMessageKey,
  params?: Record<string, string | number>,
): string {
  const text = (i18nFor("en").t as (key: string, options: object) => string)(key, {
    ns: "server",
    ...params,
  });

  if (text === key) {
    throw new Error(`Unknown server message key "${key}".`);
  }
  return text;
}

/** The key and placeholder values of an English server message, or null. */
export function matchServerMessage(
  text: string,
): { key: string; params: Record<string, string> } | null {
  const known = exact.get(text);
  if (known) {
    return { key: known, params: {} };
  }

  for (const { key, names, expression } of patterns) {
    const match = expression.exec(text);
    if (match) {
      return {
        key,
        params: Object.fromEntries(names.map((name, index) => [name, match[index + 1]])),
      };
    }
  }
  return null;
}

/** A server message in the language of `instance`; unknown texts stay as they are. */
export function translateServerMessage(text: string, instance: i18n): string {
  const found = matchServerMessage(text.trim());
  if (!found) {
    return text;
  }

  return (instance.t as (key: string, options: object) => string)(found.key, {
    ns: "server",
    ...found.params,
  });
}
