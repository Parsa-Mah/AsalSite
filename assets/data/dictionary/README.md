# French dictionary entries

The dictionary page (`/learn/dictionnaire/?mot=<word>`) reads
[`assets/js/dictionary-words.js`](../../js/dictionary-words.js) (`window.AsalDictionary`), which
contains the 1,352 Wordle answer words only, so the page also works when opened directly from disk.

## Source

- Source: [Dicode](https://dicode.fr), published by Nuagic SAS — the open dataset is
  [nuagic/dicode-definitions](https://huggingface.co/datasets/nuagic/dicode-definitions) and the
  per-word JSON files used here are `https://dicode.fr/data/words/<slug>.json` (retrieved 2026-12-31).
  For homographs, Dicode numbers the variants (`<slug>-2`, …); each Wordle answer keeps the entry
  whose headword matches the Wordle display spelling (for example `peche` resolves to
  `peche-2` → « Pêche », not `peche` → « Péché »).
- Dicode's general dictionary has 52,679 words / 68,967 senses; the Wordle answers are covered by
  1,351 Dicode entries (base or `-2` slug variants; 93 entries use a `-2` variant). The remaining
  answer, `VIENS`, is stored as the conjugated form of the Dicode entry `venir` (the `formOf` field
  points to it). The embedded file contains 1,352 entries and 2,755 senses.
- Dicode built its word list from Lexique 3.83 and French Wiktionary; its definitions were generated
  by Anthropic Claude models in 2026 and were not reviewed definition by definition by a
  lexicographer. Errors are possible.

## License and attribution

Licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) (commercial reuse is
allowed with attribution and share-alike). Requested attribution: **"Dicode (https://dicode.fr),
Nuagic SAS"**, with a link to <https://dicode.fr>, plus the Lexique citation:

> New, B., Pallier, C., Brysbaert, M., Ferrand, L. (2004). Lexique 2: A New French Lexical
> Database. *Behavior Research Methods, Instruments, & Computers*, 36(3), 516–524.

The derived dictionary file `assets/js/dictionary-words.js` is offered under the same license.

## Changes and estimated levels

For each of the 1,352 answers we kept: Dicode headword, category, difficulty score, source slug,
and up to four senses (sorted by Dicode's relative frequency) with one definition, optional short
gloss, example, register, and up to four synonyms. Definitions are selected from Dicode's reading
levels according to the estimated CEFR band: A1/A2 → `elementaire` (fallback `enfant`/`college`),
B1/B2 → `college` (fallback `elementaire`/`lycee`), C1/C2 → `adulte` (fallback `lycee`/`college`).
French typography was normalized in the extracted text (curly apostrophes, ellipses, non-breaking
spaces before `: ; ! ?`).

The displayed CEFR band is an **estimate**, not an official CEFR classification. It maps Dicode's
`difficulty` score (0–100, computed from Lexique 3.83 frequency):

| Difficulty | Estimated CEFR |
| --- | --- |
| 0–4 | A1 |
| 5–9 | A2 |
| 10–19 | B1 |
| 20–34 | B2 |
| 35–54 | C1 |
| 55–100 | C2 |

Dicode's own reading-level labels and definitions are adapted; the full Dicode dataset has seven
reading levels per sense and should be consulted for a richer reference.
