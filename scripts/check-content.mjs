#!/usr/bin/env node
// Validate learning-content taxonomies, packs, and matching UI catalog labels.
// Usage: node scripts/check-content.mjs [content-dir]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const contentDir = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.join(root, "content");
const i18nDir = path.join(root, "assets", "i18n");
const errors = [];

const LANGUAGE_PATTERN = /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/;
const LEVEL_PATTERN = /^[A-Za-z0-9][A-Za-z0-9-]*$/;
const SKILL_PATTERN = /^[a-z][a-z0-9-]*$/;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const TAXONOMY_KEYS = [
  "learningLanguage",
  "levelSystem",
  "levels",
  "schemaVersion",
  "skills",
];
const PACK_KEYS = [
  "description",
  "id",
  "items",
  "learningLanguage",
  "level",
  "schemaVersion",
  "skills",
  "title",
];
const PACK_REQUIRED_KEYS = [
  "id",
  "items",
  "learningLanguage",
  "level",
  "schemaVersion",
  "skills",
  "title",
];
const ITEM_KEYS = ["data", "id", "prompt", "type"];
const CONJUGATION_DATA_KEYS = [
  "verb",
  "mood",
  "tense",
  "person",
  "subject",
  "answer",
  "acceptedAnswers",
  "explanation",
];
const CONJUGATION_REQUIRED_KEYS = ["verb", "mood", "tense", "person", "answer"];
const PERSON_VALUES = new Set(["1s", "2s", "3s", "1p", "2p", "3p"]);
const VOCABULARY_DATA_KEYS = [
  "word",
  "partOfSpeech",
  "gender",
  "definition",
  "example",
  "acceptedAnswers",
  "explanation",
];
const VOCABULARY_REQUIRED_KEYS = ["word", "partOfSpeech", "definition"];
const PARTS_OF_SPEECH = new Set([
  "noun",
  "verb",
  "adjective",
  "adverb",
  "pronoun",
  "determiner",
  "preposition",
  "conjunction",
  "interjection",
  "expression",
]);
const GENDERS = new Set(["masculine", "feminine"]);

function fail(scope, message) {
  errors.push(`${scope}: ${message}`);
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isNonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function readJson(filePath, scope) {
  let stat;
  try {
    stat = fs.lstatSync(filePath);
  } catch (error) {
    fail(scope, `cannot read file (${error.message})`);
    return undefined;
  }
  if (stat.isSymbolicLink()) {
    fail(scope, "refusing symlinked file");
    return undefined;
  }
  if (!stat.isFile()) {
    fail(scope, "path is not a regular file");
    return undefined;
  }
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch (error) {
    fail(scope, `invalid JSON (${error.message})`);
    return undefined;
  }
}

function loadCatalogs() {
  const stringsByLocale = new Map();
  if (!fs.existsSync(i18nDir)) {
    fail("assets/i18n", "catalog directory is missing");
    return stringsByLocale;
  }
  const i18nStat = fs.lstatSync(i18nDir);
  if (i18nStat.isSymbolicLink()) {
    fail("assets/i18n", "refusing symlinked catalog directory");
    return stringsByLocale;
  }
  if (!i18nStat.isDirectory()) {
    fail("assets/i18n", "catalog path is not a directory");
    return stringsByLocale;
  }
  for (const fileName of fs.readdirSync(i18nDir).filter((name) => name.endsWith(".json"))) {
    const catalog = readJson(path.join(i18nDir, fileName), `assets/i18n/${fileName}`);
    if (catalog === undefined) {
      continue;
    }
    if (!isPlainObject(catalog) || !isPlainObject(catalog.strings)) {
      fail(`assets/i18n/${fileName}`, "catalog must contain a strings object");
      continue;
    }
    stringsByLocale.set(fileName, catalog.strings);
  }
  return stringsByLocale;
}

function checkSchemas() {
  if (!contentDirReady) {
    return;
  }
  const schemaFiles = [
    "taxonomy.schema.json",
    "content-pack.schema.json",
    "conjugation-item.schema.json",
    "vocabulary-item.schema.json",
  ];
  for (const fileName of schemaFiles) {
    const filePath = path.join(contentDir, "schema", fileName);
    const scope = `content/schema/${fileName}`;
    if (!fs.existsSync(filePath)) {
      fail(scope, "schema file is missing");
      continue;
    }
    const schema = readJson(filePath, scope);
    if (schema === undefined) {
      continue;
    }
    if (!isPlainObject(schema) || schema.$schema !== "https://json-schema.org/draft/2020-12/schema") {
      fail(scope, "schema must use JSON Schema draft 2020-12");
    }
  }
}

function validateTaxonomy(taxonomy, language, scope, catalogs) {
  if (!isPlainObject(taxonomy)) {
    fail(scope, "taxonomy must be a JSON object");
    return null;
  }
  const keys = Object.keys(taxonomy).sort();
  if (keys.join(",") !== TAXONOMY_KEYS.join(",")) {
    fail(scope, `expected keys ${TAXONOMY_KEYS.join(", ")}`);
  }
  if (taxonomy.schemaVersion !== 1) {
    fail(scope, "schemaVersion must be 1");
  }
  if (taxonomy.learningLanguage !== language) {
    fail(scope, `learningLanguage must match folder (${language})`);
  }
  if (
    typeof taxonomy.learningLanguage !== "string" ||
    !LANGUAGE_PATTERN.test(taxonomy.learningLanguage)
  ) {
    fail(scope, "learningLanguage must be a valid BCP 47 tag");
  }
  if (!isNonEmptyString(taxonomy.levelSystem)) {
    fail(scope, "levelSystem must be a non-empty string");
  }

  if (!Array.isArray(taxonomy.levels) || taxonomy.levels.length === 0) {
    fail(scope, "levels must be a non-empty array");
  } else {
    const seen = new Set();
    for (const level of taxonomy.levels) {
      if (!isNonEmptyString(level) || !LEVEL_PATTERN.test(level)) {
        fail(scope, `invalid level: ${JSON.stringify(level)}`);
        continue;
      }
      if (seen.has(level)) {
        fail(scope, `duplicate level: ${level}`);
      }
      seen.add(level);
    }
  }

  if (!Array.isArray(taxonomy.skills) || taxonomy.skills.length === 0) {
    fail(scope, "skills must be a non-empty array");
  } else {
    const seen = new Set();
    for (const skill of taxonomy.skills) {
      if (!isNonEmptyString(skill) || !SKILL_PATTERN.test(skill)) {
        fail(scope, `invalid skill id: ${JSON.stringify(skill)}`);
        continue;
      }
      if (seen.has(skill)) {
        fail(scope, `duplicate skill: ${skill}`);
      }
      seen.add(skill);
    }
  }

  const levels = Array.isArray(taxonomy.levels) ? taxonomy.levels : [];
  const skills = Array.isArray(taxonomy.skills) ? taxonomy.skills : [];
  for (const [catalogName, strings] of catalogs) {
    for (const skill of skills) {
      const key = `skills.${skill}`;
      if (!isNonEmptyString(strings[key])) {
        fail(scope, `${catalogName} is missing label ${key}`);
      }
    }
    for (const level of levels) {
      const key = `levels.${String(level).toLowerCase()}`;
      if (!isNonEmptyString(strings[key])) {
        fail(scope, `${catalogName} is missing label ${key}`);
      }
    }
  }
  return { levels: new Set(levels), skills: new Set(skills) };
}

function validateDataKeys(data, allowedKeys, requiredKeys, scope) {
  const keys = Object.keys(data).sort();
  const unknown = keys.filter((key) => !allowedKeys.includes(key));
  if (unknown.length > 0) {
    fail(scope, `unknown data keys: ${unknown.join(", ")}`);
  }
  const missing = requiredKeys.filter((key) => !keys.includes(key));
  if (missing.length > 0) {
    fail(scope, `missing data keys: ${missing.join(", ")}`);
  }
}

function validateAcceptedAnswers(data, scope) {
  if (data.acceptedAnswers === undefined) {
    return;
  }
  if (!Array.isArray(data.acceptedAnswers) || data.acceptedAnswers.length === 0) {
    fail(scope, "acceptedAnswers must be a non-empty array when present");
    return;
  }
  const seen = new Set();
  for (const answer of data.acceptedAnswers) {
    if (!isNonEmptyString(answer)) {
      fail(scope, "acceptedAnswers entries must be non-empty strings");
      continue;
    }
    if (seen.has(answer)) {
      fail(scope, `duplicate accepted answer: ${answer}`);
    }
    seen.add(answer);
  }
}

function validateConjugationData(data, scope) {
  validateDataKeys(data, CONJUGATION_DATA_KEYS, CONJUGATION_REQUIRED_KEYS, scope);
  if (!isNonEmptyString(data.verb)) {
    fail(scope, "data.verb must be a non-empty string");
  }
  if (typeof data.mood !== "string" || !SKILL_PATTERN.test(data.mood)) {
    fail(scope, "data.mood must be a lowercase kebab-case slug");
  }
  if (typeof data.tense !== "string" || !SKILL_PATTERN.test(data.tense)) {
    fail(scope, "data.tense must be a lowercase kebab-case slug");
  }
  if (typeof data.person !== "string" || !PERSON_VALUES.has(data.person)) {
    fail(scope, "data.person must be one of 1s, 2s, 3s, 1p, 2p, 3p");
  }
  if (data.subject !== undefined && !isNonEmptyString(data.subject)) {
    fail(scope, "data.subject must be a non-empty string when present");
  }
  if (!isNonEmptyString(data.answer)) {
    fail(scope, "data.answer must be a non-empty string");
  }
  validateAcceptedAnswers(data, scope);
  if (data.explanation !== undefined && !isNonEmptyString(data.explanation)) {
    fail(scope, "data.explanation must be a non-empty string when present");
  }
}

function validateVocabularyData(data, scope) {
  validateDataKeys(data, VOCABULARY_DATA_KEYS, VOCABULARY_REQUIRED_KEYS, scope);
  if (!isNonEmptyString(data.word)) {
    fail(scope, "data.word must be a non-empty string");
  }
  if (typeof data.partOfSpeech !== "string" || !PARTS_OF_SPEECH.has(data.partOfSpeech)) {
    fail(scope, "data.partOfSpeech must be a known part of speech");
  }
  if (data.gender !== undefined && (typeof data.gender !== "string" || !GENDERS.has(data.gender))) {
    fail(scope, "data.gender must be masculine or feminine when present");
  }
  if (!isNonEmptyString(data.definition)) {
    fail(scope, "data.definition must be a non-empty string");
  }
  if (data.example !== undefined && !isNonEmptyString(data.example)) {
    fail(scope, "data.example must be a non-empty string when present");
  }
  validateAcceptedAnswers(data, scope);
  if (data.explanation !== undefined && !isNonEmptyString(data.explanation)) {
    fail(scope, "data.explanation must be a non-empty string when present");
  }
}

function validatePack(pack, fileName, language, taxonomyIndex, scope) {
  if (!isPlainObject(pack)) {
    fail(scope, "content pack must be a JSON object");
    return false;
  }
  const keys = Object.keys(pack).sort();
  const unknown = keys.filter((key) => !PACK_KEYS.includes(key));
  if (unknown.length > 0) {
    fail(scope, `unknown keys: ${unknown.join(", ")}`);
  }
  const missing = PACK_REQUIRED_KEYS.filter((key) => !keys.includes(key));
  if (missing.length > 0) {
    fail(scope, `missing keys: ${missing.join(", ")}`);
  }
  if (pack.schemaVersion !== 1) {
    fail(scope, "schemaVersion must be 1");
  }
  if (typeof pack.id !== "string" || !SLUG_PATTERN.test(pack.id)) {
    fail(scope, "id must be a lowercase kebab-case slug");
  } else if (`${pack.id}.json` !== fileName) {
    fail(scope, `file name must match id (${pack.id}.json)`);
  }
  if (pack.learningLanguage !== language) {
    fail(scope, `learningLanguage must match folder (${language})`);
  }
  if (!isNonEmptyString(pack.title)) {
    fail(scope, "title must be a non-empty string");
  }
  if (pack.description !== undefined && !isNonEmptyString(pack.description)) {
    fail(scope, "description must be a non-empty string when present");
  }
  if (typeof pack.level !== "string" || !taxonomyIndex.levels.has(pack.level)) {
    fail(scope, `level must be one of the taxonomy levels (${pack.level})`);
  }
  if (!Array.isArray(pack.skills) || pack.skills.length === 0) {
    fail(scope, "skills must be a non-empty array");
  } else {
    const seen = new Set();
    for (const skill of pack.skills) {
      if (typeof skill !== "string" || !taxonomyIndex.skills.has(skill)) {
        fail(scope, `unknown skill tag: ${JSON.stringify(skill)}`);
      } else if (seen.has(skill)) {
        fail(scope, `duplicate skill tag: ${skill}`);
      }
      seen.add(skill);
    }
  }
  if (!Array.isArray(pack.items) || pack.items.length === 0) {
    fail(scope, "items must be a non-empty array");
    return false;
  }
  const itemIds = new Set();
  pack.items.forEach((item, index) => {
    const itemScope = `${scope}#${index + 1}`;
    if (!isPlainObject(item)) {
      fail(itemScope, "item must be a JSON object");
      return;
    }
    const itemKeys = Object.keys(item).sort();
    if (itemKeys.join(",") !== ITEM_KEYS.join(",")) {
      fail(itemScope, `expected keys ${ITEM_KEYS.join(", ")}`);
    }
    if (typeof item.id !== "string" || !SLUG_PATTERN.test(item.id)) {
      fail(itemScope, "id must be a lowercase kebab-case slug");
    } else {
      if (itemIds.has(item.id)) {
        fail(itemScope, `duplicate item id: ${item.id}`);
      }
      itemIds.add(item.id);
    }
    if (typeof item.type !== "string" || !SKILL_PATTERN.test(item.type)) {
      fail(itemScope, "type must be a lowercase kebab-case id");
    }
    if (!isNonEmptyString(item.prompt)) {
      fail(itemScope, "prompt must be a non-empty string");
    }
    if (!isPlainObject(item.data)) {
      fail(itemScope, "data must be a JSON object");
    } else if (item.type === "conjugation") {
      validateConjugationData(item.data, itemScope);
    } else if (item.type === "vocabulary") {
      validateVocabularyData(item.data, itemScope);
    } else {
      fail(itemScope, `unknown item type: ${item.type} (expected conjugation or vocabulary)`);
    }
  });
  return true;
}

let contentDirReady = false;
if (!fs.existsSync(contentDir)) {
  fail(contentDir, "content directory is missing");
} else {
  const contentStat = fs.lstatSync(contentDir);
  if (contentStat.isSymbolicLink()) {
    fail(contentDir, "refusing symlinked content directory");
  } else if (!contentStat.isDirectory()) {
    fail(contentDir, "content path is not a directory");
  } else {
    contentDirReady = true;
  }
}

checkSchemas();
const catalogs = loadCatalogs();
const contentEntries = contentDirReady
  ? fs.readdirSync(contentDir, { withFileTypes: true })
  : [];
for (const entry of contentEntries) {
  if (entry.isSymbolicLink()) {
    fail(`content/${entry.name}`, "refusing symlinked content entry");
  }
}
const languageDirs = contentEntries
  .filter((entry) => entry.isDirectory() && entry.name !== "schema")
  .map((entry) => entry.name)
  .sort();

if (languageDirs.length === 0) {
  fail("content", "no learning-language content directories found");
}

let packCount = 0;
for (const language of languageDirs) {
  const languageScope = `content/${language}`;
  if (!LANGUAGE_PATTERN.test(language)) {
    fail(languageScope, "folder name must be a valid BCP 47 learning-language tag");
  }
  const taxonomyPath = path.join(contentDir, language, "taxonomy.json");
  if (!fs.existsSync(taxonomyPath)) {
    fail(languageScope, "taxonomy.json is missing");
    continue;
  }
  const taxonomy = readJson(taxonomyPath, `${languageScope}/taxonomy.json`);
  if (taxonomy === undefined) {
    continue;
  }
  const taxonomyIndex = validateTaxonomy(
    taxonomy,
    language,
    `${languageScope}/taxonomy.json`,
    catalogs
  );
  if (!taxonomyIndex) {
    continue;
  }
  const packsDir = path.join(contentDir, language, "packs");
  let packsStat;
  try {
    packsStat = fs.lstatSync(packsDir);
  } catch (error) {
    if (error.code === "ENOENT") {
      continue;
    }
    fail(`${languageScope}/packs`, `cannot inspect packs directory (${error.message})`);
    continue;
  }
  if (packsStat.isSymbolicLink()) {
    fail(`${languageScope}/packs`, "refusing symlinked packs directory");
    continue;
  }
  if (!packsStat.isDirectory()) {
    fail(`${languageScope}/packs`, "packs must be a directory");
    continue;
  }
  for (const fileName of fs
    .readdirSync(packsDir)
    .filter((name) => name.endsWith(".json"))
    .sort()) {
    const scope = `${languageScope}/packs/${fileName}`;
    const pack = readJson(path.join(packsDir, fileName), scope);
    if (pack !== undefined && validatePack(pack, fileName, language, taxonomyIndex, scope)) {
      packCount += 1;
    }
  }
}

if (errors.length > 0) {
  console.error("content checks failed:");
  for (const error of errors) {
    console.error(`- ${error}`);
  }
  process.exit(1);
}

console.log(
  `content checks passed: ${languageDirs.length} learning language(s), ${packCount} content pack(s) validated.`
);
