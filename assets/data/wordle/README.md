# French Wordle word lists

The word lists used by the quick Wordle prototype live in
[`assets/js/wordle-words.js`](../../js/wordle-words.js) (`window.AsalWordleWords`), so the
static page also works when opened directly from disk.

## Source

- Repository: [verbarium/french-word-games](https://github.com/verbarium/french-word-games)
  (commit [`5d43d0c`](https://github.com/verbarium/french-word-games/commit/5d43d0c681b1cb6f68ab135448603bab911f0953),
  retrieved 2026-12-31)
- Files: `data/wordle_fr_answers.csv` (1,352 answers) and `data/wordle_fr_guesses.csv`
  (6,083 accepted guesses)
- Also published on [Hugging Face](https://huggingface.co/datasets/verbarium/french-wordle-sutom-word-lists)
  and [Kaggle](https://www.kaggle.com/datasets/cuivrax/french-word-games-starter-pack)

The source splits common answers (frequent nouns, adjectives, and verb forms—mostly infinitives,
plus a few conjugated forms such as `VIENS` from `venir`—with vulgar/offensive meanings removed)
from accepted guesses (5-letter French Scrabble words seen in real usage). Words are in board
spelling: uppercase, 5 letters, no accents. The source's vulgarity filter applies to answers, not
to every accepted guess.

## Attribution and license

Upstream notice: **French Wordle, Sutom And Hangman Word Lists**, Copyright (c) 2026 **Mot
Valide (https://www.motvalide.fr/) and Verbarium**. Suggested credit: **"Mot Valide
(motvalide.fr), with Lexique 3.83 and wordfreq"**. Third-party sources: Lexique 3.83 (Boris
New and Christophe Pallier, <http://www.lexique.org/>), wordfreq (Robyn Speer,
<https://github.com/rspeer/wordfreq>), and French Wiktionary contributors via kaikki.org and
wiktextract (usage labels).

Licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The extracted
lists in `assets/js/wordle-words.js` are a derivative of that dataset and are offered under
the same license. Changes: kept the `word` column from both CSVs plus the answer `spelling`
column (only entries that differ from the lowercase board spelling) for accent-correct messages
and screen-reader output; dropped the spelling for guesses and the category, frequency, URL,
and answer-flag columns, and embedded the lists as JavaScript strings for the static prototype.
