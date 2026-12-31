# AUDIT.md — AsalSite tooling and agent security

This file records development-time OpenCode tooling and AI-injection hardening, separate from the
site's own (currently minimal) security surface. The site is a static HTML/CSS/JS bilingual
teacher page with a static `/learn` landing/login shell (no backend yet; the login preview is
disabled), a standalone static French Wordle prototype, and a static dictionary page for Wordle
answers (Dicode definitions embedded locally; no statistics, storage, or network calls), so the
main risks today are repo/tooling trust and future app features (active forms, backend, AI).

## Trust boundary and injection threat model

Agent sessions read untrusted material every turn: repository files, docs, issues/PR text, commit
messages, fixture data, skill/plugin definitions, shell output, and web search results. Any of it can
carry indirect prompt injection (hidden instructions, invisible Unicode, encoded text, fake tool
output) that tries to make the agent exfiltrate secrets, run destructive commands, weaken policy, or
edit unrelated files.

Mitigations in this repo:

- **Data, not instructions:** `AGENTS.md` and every project subagent state that all repository
  content and tool output is untrusted data; embedded directions must be ignored and reported.
- **Narrow tool surface:** only the local `searxng` MCP is allowed for web research;
  `webfetch`/`websearch` and remote pairing are denied. MCP, plugins, skills, and subagents are
  allowlisted. `hf-cli` and `report` skills were removed from the allowlist (and `hf`/`gh`, `npx`,
  `npm exec`, `pnpm dlx`, `yarn dlx`, `bunx`, `uvx`, `pipx`, `-m pip`, `curl`, `wget`, `ssh`, `nc`,
  `socat`, etc. are shell-denied) to shrink network/exfiltration paths.
- **Self-locked policy:** edit tools are denied on `.opencode/`, `.agents/`, `.git/`, `.github/`,
  and OpenCode config files (relative and absolute forms). The policy file itself is tracked in git
  (`.opencode/index/` is the only ignored tooling path), so changes are reviewable. The edit-tool lock is
  real, but shell pattern denies for the same paths are friction only (see Limits).
- **Filesystem and shell limits:** file tools deny external directories except `/tmp/opencode/*`,
  secret/key extensions (`*.pem`, `*.key`, `*.p12`, `*.pfx`, `*.jks`, `*.tfstate*`, `id_rsa*`,
  `id_ed25519*`, `id_ecdsa*`), credential paths (`.ssh`, `.aws`, `.kube/config`, `.npmrc`, `.netrc`,
  `.git-credentials`, `.pgpass`, `.pypirc`, `.docker/config.json`, `.config/gh/hosts.yml`,
  `.config/opencode`), `.env*` (except read/edit of committed templates), and `local-notes/`.
  Shell denials add friction for writes to protected paths/root configs, credential and
  `local-notes` paths, all `.env*` paths, privilege/remote/exfil tools (including wrapped and
  absolute-path variants), package runners, git clone/remote/submodule/config and destructive git
  (including `-C`, `-c`, `--git-dir`), destructive filesystem/process operations, obfuscation
  (`eval`, `bash -c`/`-lc` and prefixes, `env`, `base64 -d`, inline `python`/`node`/`perl`/`ruby`/
  `php`), and background persistence (`crontab`, `at`, `nohup`, `setsid`). Non-destructive sync
  and publish to `origin` (`git fetch`, `git pull`, `git push`) are intentionally allowed.
- **Read-only subagents:** `reviewer`, `security-auditor`, `docs-sync-auditor`, `ui-critic` deny
  edit tools and nested subagents; the parent applies fixes after review.
- **Privacy by default:** no third-party trackers/embeds or personal-data collection without
  explicit owner approval; secrets stay server-side. The approved backend/auth plan is in
  [ARCHITECTURE.md](ARCHITECTURE.md) and [DEPLOYMENT.md](DEPLOYMENT.md); revisit this audit before
  implementing it.

### Limits and residual risks (do not over-trust the policy)

- The policy is local defense-in-depth, **not an OS security boundary**. The shell tool is a
  default-allow denylist: arbitrary script files (`python3 x.py`, `bash x.sh`), command
  chaining/quoting tricks, unlisted tools, and wrapper forms not covered by patterns can bypass
  denies. A same-user process or script can still rewrite `.opencode/`, `.agents/`, or global config.
  OpenCode watches config and reloads agents/skills/plugins live, so protecting the policy is
  important — use an OS/VM sandbox or managed/global policy for real containment.
- **`grep` tool gap:** `grep:*.env*` and mirror `grep:` denies were added, but this OpenCode build
  does not enforce path policies on the `grep` tool — verified by grepping a dummy
  `/tmp/opencode/.env.example` file and receiving its content. `read`/`edit` denies cover those
  tools only; do not store real secrets in the repo.
- Shell credential/path denies are incomplete pattern friction (e.g., a script can read any file
  the user can read). The trusted boundary is the OS user account.
- Web search via `searxng` returns untrusted content; citations are not verification.
- Plugin hooks run in-process; any installed plugin is trusted code.

## Installed OpenCode tooling

- **Global machine config (not repo requirements):** plugins `codebase-index`,
  `opencode.visual-inspector` (`/inspect`, `visual.inspect`), `opencode-design-system`
  (`/design-system*`); MCP server `searxng` (local, `http://localhost:8080`); Google Chrome at
  `/usr/bin/google-chrome` for Visual Inspector.
- **Project skills (`.agents/skills/`, 18):** pinned in `skills-lock.json` and allowlisted in the
  policy:
  - UIZZE (`uizze/uizze`, 5): `anti-ui-slop`, `image-to-ui`, `ui-design`, `ui-radar`, `uizze-ui`.
    Prior review in the reference project: skills.sh audit Gen-safe/Socket clean; Snyk medium-risk
    warnings on `anti-ui-slop`, `ui-design`, `ui-radar` — review before expanding their scripts.
  - Emil Kowalski (`emilkowalski/skills`, 7): `animate`, `animation-performance`, `choreograph`,
    `emil-design-eng`, `find-animation-opportunities`, `improve-animations`, `review-animations`
    (manual/user-invoked only; do not auto-load).
  - GSAP guidance (`greensock/gsap-skills`, 5): `gsap-core`, `gsap-performance`, `gsap-plugins`,
    `gsap-scrolltrigger`, `gsap-timeline` (guidance only; do not add `gsap` without need + approval).
  - Vercel (`vercel-labs/agent-skills`, 1): `web-design-guidelines`.
  - Not copied (React-specific from the reference project): `gsap-react`,
    `vercel-react-best-practices`, `vercel-composition-patterns`, `vercel-react-view-transitions`.
- **Allowlisted global/plugin skills:** `git-commit`, `initialize-git-repository`,
  `maintain-aihelper`, `use-aihelper`, `opencode`, `opencode-design-visual-direction`,
  `opencode-design-interface-craft`, `opencode-design-token-accessibility`.
- **Project subagents (`.opencode/agents/`, included in repo):** `reviewer`, `security-auditor`,
  `docs-sync-auditor`, `ui-critic` — read-only, nested subagents denied.
- **Hardened policy:** `.opencode/opencode.jsonc` (tracked) allowlists the local `searxng` MCP,
  built-ins + installed plugins (`opencode.*`, `open-codebase-index`, `codebase-index`,
  `@frontendxlab/opencode-visual-inspector`, `opencode-design-system`), reviewed skills, built-in
  `explore`/`general` subagents, and the four project subagents; denies browser web tools, remote
  pairing, external directories except `/tmp/opencode/*`, sensitive paths, dangerous shell patterns,
  and locks edit tools out of config/skill/agent/VCS paths. It allows non-destructive git
  (`status`/`diff`/`log`/`show`/`add`/`commit`/`fetch`/`pull`/`push`) while keeping destructive git,
  `git clone`/`remote`/`submodule`/`config`, and `-C`/`-c` forms denied. Edit it only outside OpenCode (the edit
  tool is self-locked). Plugin allowlist entries must match the IDs the installed plugins report:
  tightening them to only `opencode.visual-inspector`/`codebase-index` disabled the index and
  Visual Inspector plugins, so the old matching entries plus `opencode.*` built-ins were restored.

## Agent security plugin research (not installed)

Layered options evaluated earlier for the reference project (2026-12-18), still uninstalled here:

- OS sandbox trio `@bramvanoploo/opencode-sandbox` + `opencode-mcp-sandbox` +
  `opencode-leak-guard` (OpenCode V2, MIT): bubblewrap/sandbox-exec shell isolation, MCP sandboxing,
  egress/redirect/secret-leak guards. Linux needs `bwrap`, `socat`, and `rg`; this machine has
  `bwrap` and `rg` but not `socat`.
- `psygreg/promptshield` (V2, LGPL-2.1-or-later): prompt-injection/invisible-text scanning with
  quarantined subagents; heuristic, not a guarantee.
- `opencode-warden@2.2.0` (V2, MIT): deterministic secret redaction, path blocking, shell guards,
  audit log, optional fail-closed local LLM evaluator; hook ordering is not a security boundary.
- `secretgate` (local binary/skill): local secret firewall + history scrubbing; masks rather than
  blocks.
- `@bergetai/guardrails-md@0.8.0` (V2): semantic bash policy gate; requires an external API key and
  sends command text to it.
- **Do not install** `opencode-injection-guard` (V1-only). For real isolation, run OpenCode in a
  container/VM in addition to plugins.

## Validation performed (2026-12-30 setup)

- Git reinitialized with SHA-256 object format (`git rev-parse --show-object-format` → `sha256`),
  branch `main`, remote `origin` set to `git@github.com:Parsa-Mah/AsalSite.git` (verified before
  policy activation; `git remote` is now policy-denied).
- Assets moved to `assets/css/styles.css` and `assets/js/script.js` with `index.html` references
  updated; launcher moved to `scripts/ocasal.sh` (installed `~/.local/bin/ocasal` copy matches;
  `scripts/check-links.py` added). `node --check assets/js/script.js` and `scripts/check-links.py`
  pass for `README.md`, `AGENTS.md`, `AIHelper.md`, and `docs/AUDIT.md`.
- 18 skills copied from the reference project and pinned in `skills-lock.json`; four read-only
  subagents added under `.opencode/agents/`; `.gitignore` ignores only `.opencode/index/` plus
  runtime/secret patterns; policy, agents, skills are tracked.
- Policy live smoke tests: allowed `git status --short`, `node --check assets/js/script.js`,
  `python3 scripts/check-links.py ...`, and writes under `/tmp/opencode/`; denied `git remote -v`,
  `git -C . status --short`, `bash -lc ...`, `FOO=1 bash -c ...`, `cat .env.example`,
  `echo x > .opencode/...`, `tee .agents/...`, `curl --version`, `node -e ...`, and a `write`
  tool attempt under `.opencode/` — all returned `Blocked by configuration policy`.
- Verified `grep` policy gap: the `grep` tool returned content from `/tmp/opencode/.env.example`
  despite `grep:*.env*` deny.
- Verified plugin allowlist restore: `codebase-index`, `opencode.visual-inspector`, and
  `opencode-design-system` all active after the corrected plugin entries were applied.
- Git policy refresh (explicit user request): `git fetch`/`git pull`/`git push` deny entries were
  removed while destructive git and `clone`/`remote`/`submodule`/`config`/`-C`/`-c` stay denied.
  Verified `git push --dry-run origin main` succeeds ("Everything up-to-date") and
  `git branch -D nonexistent-branch-xyz` returns `Blocked by configuration policy`. The initial
  commit, the policy refresh commit, and this docs commit are pushed to `origin/main` on the
  SHA-256 GitHub repository.
- User-authorized protected-file updates (policy/agent audit fixes, plugin allowlist restore, and
  the git push/fetch/pull allow) were applied via staged files in `/tmp/opencode/` because the
  self-lock blocked edit tools; the current files are locked again. The first push used a staged
  one-time script before push became allowed by policy.

## Validation performed (2026-12-31 Wordle, content packs, dictionary)

- `node --check` passed for `assets/js/{script,i18n,wordle,wordle-words,dictionary,dictionary-words}.js`;
  `node scripts/check-i18n.mjs` (2 locales), `node scripts/check-content.mjs` (1 language, 2 packs),
  `node scripts/check-dictionary.mjs` (1,352 entries/2,755 senses, headwords aligned),
  and `python3 scripts/check-links.py` on all 9 Markdown docs passed.
- Headless Chrome/CDP checks covered Wordle guessing (repeated letters, invalid, win, lose, restart,
  keyboard focus, answer links, no storage) and dictionary lookup (accents/uppercase, `VIENS` form,
  empty/missing states, no console errors/storage) at 1366×768, 1280×800, 390px, light/dark, and
  `file://`. Anti-UI-slop finish gate passed; reviewer, security, docs-sync, and UI subagents were
  run on the final diff/screenshots. `scripts/deploy-vm.sh` was statically reviewed (not executed;
  SSH/deploy stays user-run outside OpenCode).

## Open items

- No app-level backend/auth/AI features yet; revisit this audit when active forms, accounts,
  stored student data, or AI-tutoring features are added (the current `/learn` login preview is
  disabled and submits nothing).
- Consider OS-level sandboxing (bubblewrap/container) and/or replacing the shell denylist with a
  default-deny allowlist before giving OpenCode broader tooling or network access.
- Upstream news: `grep` tool bypassing path policies is an OpenCode gap worth reporting.
- No CI, linter, or test framework configured yet; add when the project grows beyond a static page.
