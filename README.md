# AsalSite

Personal website for Asal Mahtab, a French language teacher, and a planned companion app to help learners practise French. Currently a plain static site (HTML, CSS, vanilla JavaScript): a bilingual French-first teacher page (`/` in French, `/en/` in English) with draft copy, deployed as a static preview on the lab VM, a static `/learn` landing/login shell (no backend yet; the login preview is disabled), UI locale catalogs with a small runtime (`assets/i18n/`, `assets/js/i18n.js`), learning-content taxonomy, conjugation/vocabulary payload schemas, and first CEFR A1 French packs (`content/`), a standalone French Wordle prototype at `/learn/wordle/` (no statistics; not linked from `/learn/` yet), and a dictionary page at `/learn/dictionnaire/?mot=<mot>` for Wordle answers (embedded AI-generated Dicode French definitions, estimated CEFR level, no stats/network). The deployed static preview includes `/learn/` and the i18n assets; the current deploy script also stages the Wordle prototype and dictionary page. No build step or dependencies yet. Plans: [docs/PRODUCT.md](docs/PRODUCT.md) (scope, sharing defaults, roadmap), [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) (stack, i18n/content, events, dashboard, sharing), [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) (hosting, Phase 1 preview deploy). Features will be added step by step.

## Preview locally

Open `index.html` (or `learn/index.html`, `learn/wordle/index.html`, `learn/dictionnaire/index.html?mot=ecole`) in a browser, or serve the folder from the repository root:

```bash
python3 -m http.server 8000 --bind 127.0.0.1
```

Then visit <http://localhost:8000> for French, <http://localhost:8000/en/> for English, <http://localhost:8000/learn/> for the static practice-space shell, <http://localhost:8000/learn/wordle/> for the Wordle prototype, or <http://localhost:8000/learn/dictionnaire/?mot=ecole> for the dictionary page. Asset paths are relative (`assets/...` from `/`, `../assets/...` from `/en/` and `/learn/`, `../../assets/...` from `/learn/wordle/` and `/learn/dictionnaire/`), so keep previewing from the repository root. Keep `--bind 127.0.0.1` (or open `index.html` directly): binding to all interfaces while serving the repo root would expose dotfiles such as `.opencode/`, `.agents/`, and `.git/` to the local network.

The lab VM preview is deployed; update it with `bash scripts/deploy-vm.sh` from an interactive terminal outside OpenCode (the policy blocks SSH inside OpenCode); see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Project layout

```text
AsalSite/
├── index.html               # French teacher page entry
├── en/
│   └── index.html           # English teacher page
├── learn/
│   ├── index.html           # French practice-space landing/login shell (no backend yet)
│   ├── wordle/
│   │   └── index.html       # French Wordle prototype (no stats; not linked from /learn/ yet)
│   └── dictionnaire/
│       └── index.html       # Dictionary page for Wordle answers (AI-generated Dicode definitions, estimated CEFR)
├── assets/
│   ├── css/styles.css       # tokens, layout, learn + wordle + dictionary styles, light/dark, responsive nav
│   ├── data/
│   │   ├── wordle/README.md # Wordle word-list provenance, attribution, CC BY-SA 4.0 notice
│   │   └── dictionary/README.md # Dicode definitions provenance, attribution, CEFR estimate method
│   ├── i18n/
│   │   ├── fr.json          # French UI strings (default locale)
│   │   └── en.json          # English UI strings (matching keys/placeholders)
│   └── js/
│       ├── script.js        # mobile nav (focus/Escape/outside close) and footer year
│       ├── i18n.js          # AsalI18n runtime (load/register/t/has/apply)
│       ├── wordle.js        # Wordle prototype logic (AZERTY keyboard, scoring, restart, answer link)
│       ├── wordle-words.js  # embedded word lists + answer spellings (1,352 answers, 6,083 guesses)
│       ├── dictionary.js    # dictionary page rendering and ?mot= lookup
│       └── dictionary-words.js # embedded Dicode entries for the 1,352 Wordle answers
├── content/
│   ├── schema/
│   │   ├── taxonomy.schema.json          # levels + skill tags schema
│   │   ├── content-pack.schema.json      # pack/item envelope schema
│   │   ├── conjugation-item.schema.json  # conjugation item data payload schema
│   │   └── vocabulary-item.schema.json   # vocabulary item data payload schema
│   └── fr/
│       ├── taxonomy.json    # CEFR levels + starter skill tags for French content
│       └── packs/
│           ├── a1-conjugation-present.json  # CEFR A1 present-tense conjugation items
│           └── a1-vocabulary-basics.json    # CEFR A1 everyday vocabulary items
├── scripts/
│   ├── ocasal.sh            # OpenCode launcher (installed as `ocasal`)
│   ├── deploy-vm.sh         # static VM preview deploy over SSH/nginx (run outside OpenCode)
│   ├── check-i18n.mjs       # locale catalog parity/runtime checks
│   ├── check-content.mjs    # taxonomy/pack + item payload rule checks, i18n label cross-checks
│   ├── check-dictionary.mjs # Wordle/dictionary data coverage, headword/level and link checks
│   └── check-links.py       # relative Markdown link checker
├── docs/
│   ├── PRODUCT.md           # product scope, sharing defaults, roadmap
│   ├── ARCHITECTURE.md      # stack, i18n, events, dashboard, sharing, auth plan
│   ├── DEPLOYMENT.md        # test VM layout, Phase 1 preview deploy, ports/checklist
│   └── AUDIT.md             # OpenCode tooling and agent-security notes
├── .agents/skills/          # project-scoped UI/motion skills (pinned)
├── .opencode/agents/        # read-only project subagents
├── .opencode/opencode.jsonc # hardened local policy (tracked; edit outside OpenCode)
├── AGENTS.md                # agent workflow, trust boundary, constraints
├── AIHelper.md              # compact orientation index for AI agents
└── skills-lock.json         # skill sources and hashes
```

## Checks

- `node --check assets/js/script.js` — JavaScript syntax
- `node --check assets/js/i18n.js` — i18n runtime syntax
- `node --check assets/js/wordle.js` — Wordle prototype syntax
- `node --check assets/js/wordle-words.js` — word-list data syntax
- `node --check assets/js/dictionary.js` — dictionary page syntax
- `node --check assets/js/dictionary-words.js` — dictionary data syntax
- `node scripts/check-i18n.mjs` — UI catalog shape, key/placeholder parity, and runtime smoke test
- `node scripts/check-content.mjs` — taxonomy/pack validation, conjugation/vocabulary item payload rules, and skill/level label coverage
- `node scripts/check-dictionary.mjs` — Wordle/dictionary key coverage, headword/spelling alignment, CEFR threshold mapping, `formOf` targets, and answer-link path
- `python3 scripts/check-links.py <file.md>` — verify relative Markdown links (run for each doc)
- UI finish gate (when changing UI): `node .agents/skills/anti-ui-slop/scripts/count-finish.mjs --radius 8,12,16 <changed files>`
- Manual preview: `python3 -m http.server 8000 --bind 127.0.0.1`, then check mobile (~390px), desktop, light/dark schemes, and keyboard focus

## OpenCode launcher

`ocasal` cd's into this folder and starts OpenCode:

```bash
ocasal
```

The installed command lives at `~/.local/bin/ocasal` and is a copy of `scripts/ocasal.sh`.

## Developer tooling (OpenCode)

- **Project-scoped skills (`.agents/skills/`):** 18 non-React skills pinned in `skills-lock.json` and allowlisted in the local policy. Follow [AGENTS.md](AGENTS.md) for the required UI workflow; load only the relevant skills:
  - **UIZZE (`uizze/uizze`, 5):** `ui-design`, `anti-ui-slop`, `ui-radar`, `image-to-ui`, `uizze-ui` — visual direction + finish gate.
  - **Emil Kowalski (`emilkowalski/skills`, 7):** `animate`, `choreograph`, `emil-design-eng`, `animation-performance`, `find-animation-opportunities`, `improve-animations`, `review-animations` (explicit review only).
  - **GSAP guidance (`greensock/gsap-skills`, 5):** `gsap-core`, `gsap-performance`, `gsap-plugins`, `gsap-scrolltrigger`, `gsap-timeline` — guidance only; do not add the `gsap` dependency without a concrete need and user approval.
  - **Vercel (`vercel-labs/agent-skills`, 1):** `web-design-guidelines` — code-level accessibility/UX QA alongside visual checks.
  - React-only skills from the reference project (`gsap-react`, `vercel-react-best-practices`, `vercel-composition-patterns`, `vercel-react-view-transitions`) were intentionally not copied.
- **Project subagents (`.opencode/agents/`):** read-only `reviewer`, `security-auditor`, `docs-sync-auditor`, `ui-critic`. Invocation triggers are in [AGENTS.md](AGENTS.md).
- **Hardened local policy (`.opencode/opencode.jsonc`, tracked):** allowlists the local `searxng` MCP, built-in/installed plugins, reviewed skills, built-in `explore`/`general` subagents, and the four project subagents; denies `webfetch`/`websearch`, external directories except `/tmp/opencode/*`, sensitive credential paths, destructive/exfiltration shell commands, inline interpreter/eval tricks, and locks edit tools out of `.opencode/`, `.agents/`, `.git/`, `.github/`, and OpenCode config files. Non-destructive git (`status`/`diff`/`log`/`show`/`add`/`commit`/`fetch`/`pull`/`push`) is allowed; destructive git and `clone`/`remote`/`submodule`/`config` stay denied. Edit it only outside OpenCode; it is defense-in-depth, not an OS sandbox (the shell tool can bypass patterns) — see [docs/AUDIT.md](docs/AUDIT.md).
- **Machine-level plugins (global user config, not repo requirements):** codebase-index, Visual Inspector (`/inspect`), and Design System (`/design-system*`); MCP `searxng`; Google Chrome at `/usr/bin/google-chrome` for visual verification.
- Of the OpenCode tooling paths, only `.opencode/index/` (runtime index cache) is gitignored; the policy, agents, skills, and `skills-lock.json` are tracked.

## Documentation

| Document | Purpose |
| --- | --- |
| [README.md](README.md) | Overview, layout, preview/checks, tooling |
| [AGENTS.md](AGENTS.md) | Agent workflow, trust boundary, constraints, subagents |
| [AIHelper.md](AIHelper.md) | Compact orientation index for AI agents |
| [docs/PRODUCT.md](docs/PRODUCT.md) | Product scope, learner features, sharing defaults, roadmap, open decisions |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Technical plan: dependency policy, i18n/content, events, dashboard, sharing, backend |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Test VM details, Phase 1 static preview deploy script/env vars, Phase 2 layout/ports/checklist, production gaps |
| [docs/AUDIT.md](docs/AUDIT.md) | OpenCode tooling/agent-security notes, policy limits, injection threat model |

## License

Licensed under [Creative Commons Attribution-NonCommercial 4.0 International (CC BY-NC 4.0)](https://creativecommons.org/licenses/by-nc/4.0/): you may share and adapt this project for **non-commercial purposes only**, provided you give **appropriate credit** to AsalSite / Asal, link to the license, and indicate if changes were made. Commercial use requires prior written permission. See [LICENSE](LICENSE) for the full legal code. Exceptions: the French Wordle word lists in `assets/js/wordle-words.js` and the dictionary entries in `assets/js/dictionary-words.js` are licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), with attribution and provenance in [assets/data/wordle/README.md](assets/data/wordle/README.md) and [assets/data/dictionary/README.md](assets/data/dictionary/README.md).

## Privacy

This site introduces a teacher and will host learning features, so avoid third-party trackers, analytics, ad/embed scripts, or collecting visitor/student data beyond the approved plans ([docs/PRODUCT.md](docs/PRODUCT.md), [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)) without the owner's explicit approval. Keep secrets server-side and treat user/lesson content as untrusted input.
