#!/usr/bin/env node
// Validate the embedded Wordle word list and dictionary data consistency.
// Usage: node scripts/check-dictionary.mjs
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const errors = [];

function fail(message) {
  errors.push(message);
}

function loadWindowData(filePath, property) {
  const code = fs.readFileSync(path.join(root, filePath), "utf8");
  const sandbox = { window: {} };
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);
  if (!sandbox.window[property]) {
    fail(`${filePath}: window.${property} is missing`);
    return null;
  }
  return sandbox.window[property];
}

const wordle = loadWindowData("assets/js/wordle-words.js", "AsalWordleWords");
const dictionary = loadWindowData("assets/js/dictionary-words.js", "AsalDictionary");

const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];
const WORD_PATTERN = /^[A-Z]{5}$/;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function expectedLevel(difficulty) {
  if (difficulty <= 4) return "A1";
  if (difficulty <= 9) return "A2";
  if (difficulty <= 19) return "B1";
  if (difficulty <= 34) return "B2";
  if (difficulty <= 54) return "C1";
  return "C2";
}

function normalize(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z]/g, "");
}

if (wordle) {
  if (!Array.isArray(wordle.answers) || wordle.answers.length === 0) {
    fail("wordle-words.js: answers must be a non-empty array");
  }
  if (!Array.isArray(wordle.guesses) || wordle.guesses.length === 0) {
    fail("wordle-words.js: guesses must be a non-empty array");
  }
  if (Array.isArray(wordle.answers) && Array.isArray(wordle.guesses)) {
    const answerSet = new Set(wordle.answers);
    const guessSet = new Set(wordle.guesses);
    if (answerSet.size !== wordle.answers.length) {
      fail("wordle-words.js: duplicate answers");
    }
    if (guessSet.size !== wordle.guesses.length) {
      fail("wordle-words.js: duplicate guesses");
    }
    for (const word of wordle.answers) {
      if (typeof word !== "string" || !WORD_PATTERN.test(word)) {
        fail(`wordle-words.js: invalid answer ${JSON.stringify(word)}`);
      } else if (!guessSet.has(word)) {
        fail(`wordle-words.js: answer ${word} is not an accepted guess`);
      }
    }
    for (const word of wordle.guesses) {
      if (typeof word !== "string" || !WORD_PATTERN.test(word)) {
        fail(`wordle-words.js: invalid guess ${JSON.stringify(word)}`);
      }
    }
    if (wordle.spellings && typeof wordle.spellings === "object") {
      for (const [word, spelling] of Object.entries(wordle.spellings)) {
        if (!answerSet.has(word)) {
          fail(`wordle-words.js: spelling key ${word} is not an answer`);
        }
        if (typeof spelling !== "string" || !spelling.trim()) {
          fail(`wordle-words.js: invalid spelling for ${word}`);
        }
      }
    } else {
      fail("wordle-words.js: spellings map is missing");
    }
  }
}

if (wordle && dictionary) {
  const answers = Array.isArray(wordle.answers) ? wordle.answers : [];
  const keys = Object.keys(dictionary);
  const answerKeys = answers.map((word) => word.toLowerCase());
  const keySet = new Set(keys);
  const answerKeySet = new Set(answerKeys);

  if (keys.length !== answerKeys.length) {
    fail(`dictionary-words.js: ${keys.length} entries for ${answerKeys.length} answers`);
  }
  for (const key of keys) {
    if (!SLUG_PATTERN.test(key)) {
      fail(`dictionary-words.js: invalid key ${JSON.stringify(key)}`);
    }
    if (!answerKeySet.has(key)) {
      fail(`dictionary-words.js: extra key ${key}`);
    }
  }
  for (const key of answerKeys) {
    if (!keySet.has(key)) {
      fail(`dictionary-words.js: missing key ${key}`);
    }
  }

  for (const boardWord of answers) {
    const key = boardWord.toLowerCase();
    const entry = dictionary[key];
    if (!entry) {
      continue;
    }
    const expectedSpelling = (wordle.spellings?.[boardWord] || key).toLowerCase();
    if (typeof entry.word !== "string" || !entry.word.trim()) {
      fail(`dictionary-words.js: ${key} has no headword`);
    } else if (entry.word.toLowerCase() !== expectedSpelling) {
      fail(
        `dictionary-words.js: ${key} headword "${entry.word}" does not match expected "${expectedSpelling}"`
      );
    }
    if (!LEVELS.includes(entry.level)) {
      fail(`dictionary-words.js: ${key} has invalid level ${JSON.stringify(entry.level)}`);
    }
    if (typeof entry.difficulty !== "number") {
      fail(`dictionary-words.js: ${key} has invalid difficulty ${JSON.stringify(entry.difficulty)}`);
    } else if (entry.level !== expectedLevel(entry.difficulty)) {
      fail(
        `dictionary-words.js: ${key} level ${entry.level} does not match difficulty ${entry.difficulty}`
      );
    }
    if (typeof entry.sourceSlug !== "string" || !SLUG_PATTERN.test(entry.sourceSlug)) {
      fail(`dictionary-words.js: ${key} has invalid sourceSlug ${JSON.stringify(entry.sourceSlug)}`);
    }
    if (!Array.isArray(entry.senses) || entry.senses.length === 0) {
      fail(`dictionary-words.js: ${key} has no senses`);
    } else {
      for (const [index, sense] of entry.senses.entries()) {
        if (!sense || typeof sense.definition !== "string" || !sense.definition.trim()) {
          fail(`dictionary-words.js: ${key} sense ${index + 1} has no definition`);
        }
      }
    }
    if (entry.formOf !== undefined) {
      if (
        !entry.formOf ||
        typeof entry.formOf.slug !== "string" ||
        !SLUG_PATTERN.test(entry.formOf.slug) ||
        !dictionary[entry.formOf.slug]
      ) {
        fail(`dictionary-words.js: ${key} formOf target is invalid`);
      }
    }
    const text = JSON.stringify(entry);
    if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(text)) {
      fail(`dictionary-words.js: ${key} contains control characters`);
    }
  }

  // Wordle lookup path and dictionary page/data assets must resolve.
  const wordleJs = fs.readFileSync(path.join(root, "assets/js/wordle.js"), "utf8");
  if (!wordleJs.includes("../dictionnaire/index.html?mot=")) {
    fail("assets/js/wordle.js: dictionary answer link must point to ../dictionnaire/index.html?mot=");
  }
  for (const relative of [
    "learn/dictionnaire/index.html",
    "assets/js/dictionary.js",
    "assets/js/dictionary-words.js",
  ]) {
    if (!fs.existsSync(path.join(root, relative))) {
      fail(`missing ${relative}`);
    }
  }
  for (const key of ["ecole", "viens"]) {
    if (!dictionary[key]) {
      fail(`dictionary-words.js: expected sample key ${key}`);
    }
  }
  if (dictionary.ecole && normalize(dictionary.ecole.word) !== "ecole") {
    fail("dictionary-words.js: sample key ecole is misaligned");
  }
}

if (errors.length > 0) {
  console.error("dictionary checks failed:");
  for (const error of errors) {
    console.error(`- ${error}`);
  }
  process.exit(1);
}

const answerCount = wordle?.answers?.length ?? 0;
const guessCount = wordle?.guesses?.length ?? 0;
const entryCount = dictionary ? Object.keys(dictionary).length : 0;
const senses = dictionary
  ? Object.values(dictionary).reduce((total, entry) => total + (entry.senses?.length || 0), 0)
  : 0;
console.log(
  `dictionary checks passed: ${answerCount} answers, ${guessCount} guesses, ${entryCount} dictionary entries, ${senses} senses validated.`
);
