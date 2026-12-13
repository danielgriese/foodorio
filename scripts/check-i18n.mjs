#!/usr/bin/env node
/**
 * Keeps the interface languages in step (docs/i18n.md). English is the
 * reference. Fails when another language:
 * - lacks a namespace file, or has one that English lacks;
 * - lacks a key, or has a key that English lacks;
 * - has an empty text;
 * - uses other {{placeholders}} or <tags> in a text than English does.
 * Also fails when `server.json` holds plural keys (a server message must
 * map back to exactly one key).
 *
 * Run: node scripts/check-i18n.mjs   (part of `npm run lint`)
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const ROOT = path.join(import.meta.dirname, "..", "src", "i18n", "locales");
const REFERENCE = "en";
const PLURAL = /_(zero|one|two|few|many|other)$/;

function flatten(tree, prefix = "") {
  return Object.entries(tree).flatMap(([name, value]) =>
    value !== null && typeof value === "object"
      ? flatten(value, `${prefix}${name}.`)
      : [[`${prefix}${name}`, value]],
  );
}

function load(language) {
  const files = readdirSync(path.join(ROOT, language)).filter((file) => file.endsWith(".json"));
  return new Map(
    files.map((file) => [
      file.replace(/\.json$/, ""),
      new Map(flatten(JSON.parse(readFileSync(path.join(ROOT, language, file), "utf8")))),
    ]),
  );
}

const marks = (text) =>
  [...String(text).matchAll(/\{\{\s*([\w.]+)[^}]*\}\}|<\/?(\w+)\s*\/?>/g)]
    .map((match) => match[1] ?? `<${match[2]}>`)
    .sort()
    .join(",");

/** A plural key stands for its base: languages may need different plural forms. */
const base = (key) => key.replace(PLURAL, "");

const problems = [];
const reference = load(REFERENCE);
const languages = readdirSync(ROOT, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && entry.name !== REFERENCE)
  .map((entry) => entry.name);

for (const [namespace, texts] of reference) {
  for (const [key, value] of texts) {
    if (typeof value !== "string" || value.trim() === "") {
      problems.push(`${REFERENCE}/${namespace}.json: "${key}" has no text.`);
    }
    if (namespace === "server" && PLURAL.test(key)) {
      problems.push(`${REFERENCE}/server.json: "${key}" is a plural key. Server messages have none.`);
    }
  }
}

for (const language of languages) {
  const other = load(language);

  for (const namespace of other.keys()) {
    if (!reference.has(namespace)) {
      problems.push(`${language}/${namespace}.json has no English file.`);
    }
  }

  for (const [namespace, texts] of reference) {
    const translated = other.get(namespace);
    if (!translated) {
      problems.push(`${language}/${namespace}.json is missing.`);
      continue;
    }

    const wanted = new Set([...texts.keys()].map(base));
    const given = new Set([...translated.keys()].map(base));

    for (const key of wanted) {
      if (!given.has(key)) {
        problems.push(`${language}/${namespace}.json lacks "${key}".`);
      }
    }
    for (const key of given) {
      if (!wanted.has(key)) {
        problems.push(`${language}/${namespace}.json has "${key}", which English lacks.`);
      }
    }
    for (const [key, value] of translated) {
      if (typeof value !== "string" || value.trim() === "") {
        problems.push(`${language}/${namespace}.json: "${key}" has no text.`);
        continue;
      }
      // Compare with the same key, else with any English form of the plural.
      const english =
        texts.get(key) ?? [...texts].find(([name]) => base(name) === base(key))?.[1];
      if (typeof english === "string" && !PLURAL.test(key) && marks(english) !== marks(value)) {
        problems.push(
          `${language}/${namespace}.json: "${key}" uses [${marks(value)}], English uses [${marks(english)}].`,
        );
      }
    }
  }
}

if (problems.length > 0) {
  console.error(`i18n check failed (${problems.length}):\n` + problems.map((line) => `  ${line}`).join("\n"));
  process.exit(1);
}

const count = [...reference.values()].reduce((sum, texts) => sum + texts.size, 0);
console.log(`i18n check passed: ${count} keys, languages ${[REFERENCE, ...languages].join(", ")}.`);
