#!/usr/bin/env node
// Validate UI locale catalogs and smoke-test assets/js/i18n.js with Node built-ins only.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const catalogDir = path.join(root, "assets", "i18n");
const runtimePath = path.join(root, "assets", "js", "i18n.js");
const errors = [];

const LOCALE_PATTERN = /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/;
const KEY_PATTERN = /^[a-z][a-z0-9-]*(?:\.[a-z0-9-]+)+$/;
const PLACEHOLDER_PATTERN = /\{([a-zA-Z0-9_]+)\}/g;
const CATALOG_KEYS = ["dir", "label", "locale", "schemaVersion", "strings"];

function fail(scope, message) {
  errors.push(`${scope}: ${message}`);
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function sameSet(a, b) {
  if (a.length !== b.length) {
    return false;
  }
  const sortedA = [...a].sort();
  const sortedB = [...b].sort();
  return sortedA.every((value, index) => value === sortedB[index]);
}

let catalogDirReady = false;
if (!fs.existsSync(catalogDir)) {
  fail("assets/i18n", "catalog directory is missing");
} else {
  const catalogDirStat = fs.lstatSync(catalogDir);
  if (catalogDirStat.isSymbolicLink()) {
    fail("assets/i18n", "refusing symlinked catalog directory");
  } else if (!catalogDirStat.isDirectory()) {
    fail("assets/i18n", "catalog path is not a directory");
  } else {
    catalogDirReady = true;
  }
}

const catalogFiles = catalogDirReady
  ? fs
      .readdirSync(catalogDir)
      .filter((name) => name.endsWith(".json"))
      .sort()
  : [];

if (!catalogFiles.includes("fr.json")) {
  fail("assets/i18n", "default catalog fr.json is missing");
}

const catalogs = new Map();
const placeholderSets = new Map();

for (const fileName of catalogFiles) {
  const filePath = path.join(catalogDir, fileName);
  const scope = `assets/i18n/${fileName}`;
  const fileStat = fs.lstatSync(filePath);
  if (fileStat.isSymbolicLink()) {
    fail(scope, "refusing symlinked catalog file");
    continue;
  }
  if (!fileStat.isFile()) {
    fail(scope, "catalog path is not a regular file");
    continue;
  }
  let catalog;
  try {
    catalog = JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch (error) {
    fail(scope, `invalid JSON (${error.message})`);
    continue;
  }
  if (!isPlainObject(catalog)) {
    fail(scope, "catalog must be a JSON object");
    continue;
  }
  const actualKeys = Object.keys(catalog).sort();
  if (!sameSet(actualKeys, CATALOG_KEYS)) {
    fail(scope, `expected keys ${CATALOG_KEYS.join(", ")}`);
  }
  if (catalog.schemaVersion !== 1) {
    fail(scope, "schemaVersion must be 1");
  }
  if (typeof catalog.locale !== "string" || !LOCALE_PATTERN.test(catalog.locale)) {
    fail(scope, "locale must be a valid BCP 47 tag");
  } else if (`${catalog.locale}.json` !== fileName) {
    fail(scope, `file name must match locale (${catalog.locale}.json)`);
  }
  if (typeof catalog.label !== "string" || !catalog.label.trim()) {
    fail(scope, "label must be a non-empty string");
  } else if (catalog.label.includes("<") || catalog.label.includes(">")) {
    fail(scope, "label must be plain text without markup");
  }
  if (catalog.dir !== "ltr" && catalog.dir !== "rtl") {
    fail(scope, "dir must be ltr or rtl");
  }
  if (!isPlainObject(catalog.strings) || Object.keys(catalog.strings).length === 0) {
    fail(scope, "strings must be a non-empty object");
    continue;
  }

  const placeholders = new Map();
  for (const [key, value] of Object.entries(catalog.strings)) {
    if (!KEY_PATTERN.test(key)) {
      fail(scope, `invalid string key: ${key}`);
    }
    if (typeof value !== "string" || !value.trim()) {
      fail(scope, `string ${key} must be a non-empty string`);
      continue;
    }
    if (value.includes("<") || value.includes(">")) {
      fail(scope, `string ${key} must be plain text without markup`);
    }
    const names = [];
    for (const match of value.matchAll(PLACEHOLDER_PATTERN)) {
      names.push(match[1]);
    }
    const remainder = value.replace(PLACEHOLDER_PATTERN, "");
    if (remainder.includes("{") || remainder.includes("}")) {
      fail(scope, `string ${key} has malformed placeholder braces`);
    }
    placeholders.set(key, [...new Set(names)].sort());
  }
  catalogs.set(fileName, catalog);
  placeholderSets.set(fileName, placeholders);
}

const referenceFile = "fr.json";
if (catalogs.has(referenceFile)) {
  const reference = catalogs.get(referenceFile);
  const referenceKeys = Object.keys(reference.strings).sort();
  for (const [fileName, catalog] of catalogs) {
    if (fileName === referenceFile) {
      continue;
    }
    const keys = Object.keys(catalog.strings).sort();
    const missing = referenceKeys.filter((key) => !keys.includes(key));
    const extra = keys.filter((key) => !referenceKeys.includes(key));
    if (missing.length > 0) {
      fail(`assets/i18n/${fileName}`, `missing keys from fr.json: ${missing.join(", ")}`);
    }
    if (extra.length > 0) {
      fail(`assets/i18n/${fileName}`, `extra keys not in fr.json: ${extra.join(", ")}`);
    }
    const referencePlaceholders = placeholderSets.get(referenceFile);
    const currentPlaceholders = placeholderSets.get(fileName);
    for (const key of keys) {
      if (
        referencePlaceholders.has(key) &&
        currentPlaceholders.has(key) &&
        !sameSet(referencePlaceholders.get(key), currentPlaceholders.get(key))
      ) {
        fail(`assets/i18n/${fileName}`, `placeholders for ${key} differ from fr.json`);
      }
    }
  }
}

if (!fs.existsSync(runtimePath)) {
  fail("assets/js/i18n.js", "runtime file is missing");
} else if (fs.lstatSync(runtimePath).isSymbolicLink()) {
  fail("assets/js/i18n.js", "refusing symlinked runtime file");
} else if (!fs.lstatSync(runtimePath).isFile()) {
  fail("assets/js/i18n.js", "runtime path is not a regular file");
} else if (catalogs.has("fr.json")) {
  const runtimeCode = fs.readFileSync(runtimePath, "utf8");
  const context = vm.createContext(
    {},
    { codeGeneration: { strings: false, wasm: false } }
  );
  vm.runInContext(runtimeCode, context, { filename: "assets/js/i18n.js" });
  const api = context.AsalI18n;
  if (!api) {
    fail("assets/js/i18n.js", "runtime did not expose AsalI18n");
  } else {
    const fr = catalogs.get("fr.json");
    const en = catalogs.get("en.json");
    const check = (condition, message) => {
      if (!condition) {
        fail("assets/js/i18n.js", message);
      }
    };
    try {
      api.register("fr", fr.strings);
      if (en) {
        api.register("en", en.strings);
        check(
          api.t("en", "skills.grammar") === en.strings["skills.grammar"],
          "t() did not return the requested locale string"
        );
      }
      check(
        api.t("zz", "skills.grammar") === fr.strings["skills.grammar"],
        "t() did not fall back to the default locale"
      );
      check(api.t("fr", "missing.key") === "missing.key", "t() did not return missing keys");
      api.register("zz", { "demo.greet": "Bonjour {name}, {missing}" });
      check(
        api.t("zz", "demo.greet", { name: "Asal" }) === "Bonjour Asal, {missing}",
        "t() interpolation behavior is wrong"
      );
      let rejectedInvalidString = false;
      try {
        api.register("yy", { "demo.bad": 123 });
      } catch (error) {
        rejectedInvalidString = true;
      }
      check(rejectedInvalidString, "register() accepted a non-string value");

      const makeElement = (attributes) => {
        const map = new Map(Object.entries(attributes));
        return {
          textContent: "",
          getAttribute(name) {
            return map.has(name) ? map.get(name) : null;
          },
          setAttribute(name, value) {
            map.set(name, String(value));
          },
        };
      };
      const textElement = makeElement({ "data-i18n": "skip.content" });
      const attrElement = makeElement({
        "data-i18n-attr":
          "aria-label: nav.language; onclick: nav.menu; title: missing.key",
      });
      const documentElement = { lang: "en" };
      const document = {
        documentElement,
        querySelectorAll(selector) {
          if (selector === "[data-i18n]") {
            return [textElement];
          }
          if (selector === "[data-i18n-attr]") {
            return [attrElement];
          }
          return [];
        },
      };
      const scope = {
        ownerDocument: document,
        querySelectorAll: document.querySelectorAll,
      };
      api.apply(scope);
      const expectedText = en ? en.strings["skip.content"] : fr.strings["skip.content"];
      check(textElement.textContent === expectedText, "apply() did not set textContent");
      const expectedLabel = en ? en.strings["nav.language"] : fr.strings["nav.language"];
      check(
        attrElement.getAttribute("aria-label") === expectedLabel,
        "apply() did not set allowed attributes"
      );
      check(
        attrElement.getAttribute("onclick") === null,
        "apply() set a disallowed attribute"
      );
      check(
        attrElement.getAttribute("title") === "missing.key",
        "apply() did not resolve missing keys to the key"
      );

      const rootElement = makeElement({ "data-i18n": "nav.language" });
      rootElement.nodeType = 1;
      rootElement.ownerDocument = document;
      rootElement.querySelectorAll = () => [];
      api.apply(rootElement);
      const expectedNavLanguage = en
        ? en.strings["nav.language"]
        : fr.strings["nav.language"];
      check(
        rootElement.textContent === expectedNavLanguage,
        "apply() did not translate the root element itself"
      );
    } catch (error) {
      fail("assets/js/i18n.js", `runtime smoke test threw: ${error.message}`);
    }
  }
}

if (errors.length > 0) {
  console.error("i18n checks failed:");
  for (const error of errors) {
    console.error(`- ${error}`);
  }
  process.exit(1);
}

console.log(
  `i18n checks passed: ${catalogs.size} locale catalog(s) validated.`
);
