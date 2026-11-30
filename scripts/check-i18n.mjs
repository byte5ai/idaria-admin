// @ts-check
/* eslint-disable no-console -- a CLI reports on the console */
/**
 * i18n catalogue check: every locale under messages/ has the same namespaces
 * (one JSON file each), the same keys in each namespace, and no empty values.
 * Exits 1 with one line per finding. `npm run i18n:check`, also run in CI.
 */

import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..", "messages");

/**
 * Leaf paths of a catalogue with their values, `a.b.c` style.
 * @param {unknown} node
 * @param {string} prefix
 * @param {Map<string, unknown>} out
 * @returns {Map<string, unknown>}
 */
function flatten(node, prefix, out) {
  if (node !== null && typeof node === "object" && !Array.isArray(node)) {
    for (const [key, value] of Object.entries(node)) {
      flatten(value, prefix ? `${prefix}.${key}` : key, out);
    }
    return out;
  }
  out.set(prefix, node);
  return out;
}

/** @param {string} locale */
function namespaces(locale) {
  return readdirSync(path.join(ROOT, locale))
    .filter((file) => file.endsWith(".json"))
    .map((file) => file.replace(/\.json$/, ""))
    .sort();
}

/**
 * @param {string} locale
 * @param {string} namespace
 * @param {string[]} problems
 */
function load(locale, namespace, problems) {
  const file = path.join(ROOT, locale, `${namespace}.json`);
  try {
    return flatten(JSON.parse(readFileSync(file, "utf8")), "", new Map());
  } catch (error) {
    problems.push(`${locale}/${namespace}.json: ${String(error)}`);
    return new Map();
  }
}

/**
 * @param {string} where
 * @param {Map<string, unknown>} keys
 * @param {Set<string>} allKeys
 * @param {string[]} problems
 */
function checkKeys(where, keys, allKeys, problems) {
  for (const key of allKeys) {
    if (!keys.has(key)) problems.push(`${where}: "${key}" is missing`);
  }
  for (const [key, value] of keys) {
    if (typeof value !== "string") {
      problems.push(`${where}: "${key}" is not a string`);
    } else if (value.trim() === "") {
      problems.push(`${where}: "${key}" is empty`);
    }
  }
}

/**
 * @param {string} namespace
 * @param {Map<string, string[]>} byLocale
 * @param {string[]} problems
 */
function checkNamespace(namespace, byLocale, problems) {
  /** @type {Map<string, Map<string, unknown>>} */
  const catalogues = new Map();
  for (const [locale, present] of byLocale) {
    if (present.includes(namespace)) {
      catalogues.set(locale, load(locale, namespace, problems));
    } else {
      problems.push(`${locale}: namespace "${namespace}" is missing`);
    }
  }
  const allKeys = new Set(
    [...catalogues.values()].flatMap((keys) => [...keys.keys()]),
  );
  for (const [locale, keys] of catalogues) {
    checkKeys(`${locale}/${namespace}`, keys, allKeys, problems);
  }
}

/** @returns {string[]} */
export function checkCatalogues() {
  /** @type {string[]} */
  const problems = [];
  const locales = readdirSync(ROOT, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  if (locales.length < 2) {
    problems.push(`expected two locales, found ${locales.join(", ")}`);
  }
  const byLocale = new Map(
    locales.map((locale) => [locale, namespaces(locale)]),
  );
  const allNamespaces = [...new Set([...byLocale.values()].flat())].sort();
  for (const namespace of allNamespaces) {
    checkNamespace(namespace, byLocale, problems);
  }
  return problems;
}

const problems = checkCatalogues();
if (problems.length > 0) {
  for (const line of problems) console.error(line);
  console.error(`\n${String(problems.length)} i18n problem(s).`);
  process.exit(1);
}
console.log(
  "i18n catalogues: locales, namespaces and keys match, no empty values.",
);
