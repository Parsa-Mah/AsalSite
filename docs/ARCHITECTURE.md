# ARCHITECTURE.md — AsalSite technical plan

Status: approved plan; backend not yet implemented. The current site is a static HTML/CSS/JS
bilingual teacher page (`/` FR, `/en/` EN) with draft copy plus a static `/learn` landing/login
shell (no backend; login preview disabled); the teacher page is deployed as a Phase 1 static
preview and the deploy script includes `/learn/` (re-run outside OpenCode to publish). Product
scope and roadmap are in [PRODUCT.md](PRODUCT.md); hosting is in [DEPLOYMENT.md](DEPLOYMENT.md).

## Stack and dependency policy

- **Frontend:** plain HTML/CSS/JS, no framework or bundler. Charts and share cards are hand-made
  with SVG/Canvas. Static pages must keep working by opening `index.html` or serving the repo root.
- **Backend (Phase 2):** Node.js 22 built-ins `node:http` and `node:crypto`; **one approved external
  runtime dependency: `pg`** for PostgreSQL 18.7; SQL migrations committed as files. No web
  framework.
- **Dependency policy:** prefer hand-rolled when straightforward and safe. Add a library only when
  it is secure, actively maintained, and explicitly approved by the user. Never hand-roll password
  hashing or cryptographic primitives — use `node:crypto` (`scrypt`, `randomBytes`,
  `timingSafeEqual`) or a vetted library. The auth flow (sessions, CSRF/Origin checks, rate
  limiting) is planned on Node built-ins with security review; any external auth library requires
  explicit approval. Phase 2 commits `package.json` with pinned `pg`, a lockfile, and Node 22
  `engines`; deploys use `npm ci --omit=dev`, and transitive dependencies are covered by the
  security audit.
- **Privacy:** no third-party trackers, analytics, embeds, or SDKs; no secrets in client code or
  git.

## Frontend structure

- `/` — static teacher pages for Asal Mahtab (built): French default at `index.html`, English
  alternate at `en/index.html`, sharing `assets/css/styles.css` tokens and `assets/js/script.js`.
- `/learn` — static French landing/login shell built as `learn/index.html` (disabled login preview,
  no backend; added to the Phase 1 static preview and published on the next deploy run); the
  backend app shell (login/signup, game views, dashboard, share creation) is planned for later
  phases.
- **i18n:** UI strings live in per-locale files/pages (French first) and HTML gets correct `lang`
  attributes. **Learning content** is separate from UI strings: content packs are grouped by
  learning language and tagged with skills and level, so a new learning language is new content,
  not new code. Default locale and first learning language: French.
- **Guest vs. logged in:** curated fixed games are public and leave no application-level
  statistics, events, or analytics (normal server access logs are operational only); procedural/
  personalized games and the dashboard require login.
- **Locale strategy (Phase 1):** default French with per-locale static pages — `/` (`index.html`,
  `lang="fr"`) and `/en/` (`en/index.html`, `lang="en"`), a header language switch, relative
  `hreflang` alternates, and shared relative assets; future locales follow the same pattern, with
  no runtime framework. Static links stay relative so pages work from disk — `/learn` ships as
  `learn/index.html` (FR only for now) with relative assets; `/s/` and APIs are server-only.

## Practice events and time tracking

- Every logged-in game result records a uniform practice event: learner, UTC timestamp, duration,
  game type, skill tags, score, and the learner's timezone/day bucket.
- Active learning time counts focused/visible time with an idle cutoff; daily minutes are bucketed
  by the learner's timezone.
- The same event stream powers every dashboard metric and share card.

## Dashboard and public sharing (planned)

- **Dashboard (login-only):** daily minutes, calendar heatmap, streaks, study-time patterns,
  session history, strengths/weaknesses per skill (accuracy + recency), accuracy trend, and
  per-skill mastery — all rendered with hand-made SVG/Canvas.
- **Share creation:** explicit opt-in; nickname/anonymous identity; toggle which stats appear;
  regenerate or revoke; optional expiry. Defaults are specified in [PRODUCT.md](PRODUCT.md).
- **Public page:** `/s/<token>` rendered server-side with Open Graph and Twitter Card meta tags so
  WhatsApp, Telegram, and LinkedIn can show a rich preview on a public HTTPS deployment. Tokens
  are random (at least 128 bits), unguessable, and revocable; pages send `X-Robots-Tag: noindex,
  nofollow`, `Referrer-Policy: no-referrer`, and `Cache-Control: no-store`, and revoked links
  return a neutral "no longer available" page. All server-rendered values (nickname, stats, meta
  attributes, URLs) pass through a contextual escaping helper.
- **Share images:** generated in-browser on Canvas at 1200×630 (OG), 1080×1080 (feed), and
  1080×1920 (story). Upload is authenticated, accepts PNG only with a size limit and magic-byte/
  dimension checks, stores per-token, and is deleted on revoke/regenerate; OG meta uses the
  absolute public URL. Rich previews and Web Share cannot be fully verified on the lab VM (private
  IP, self-signed cert) — Phase 3 verifies meta tags and local fallbacks there and full previews in
  production.
- **Sharing paths:** Web Share API for links and image files (Instagram/WhatsApp/Telegram on
  mobile), copy link, plain intent URLs (LinkedIn, WhatsApp, Telegram), and PNG download fallback.
  Never expose email, real name, or account IDs.

## Backend and data (Phase 2, planned)

- Node server listens on `127.0.0.1:3100` behind nginx; dedicated PostgreSQL database `asal_prod`
  and role (see [DEPLOYMENT.md](DEPLOYMENT.md)).
- **Auth:** identifier pending decision (email or username); passwords hashed with `scrypt`;
  random session tokens; `HttpOnly`, `Secure`, `SameSite` cookies; CSRF/Origin checks; rate
  limiting; sessions revocable. Secrets live in `/etc/asal/asal.env`, never in git.
- **Data:** users, sessions, practice events, content/skill metadata, share links and share images;
  entitlements added in Phase 4. Account deletion removes credentials, practice events, shares,
  and share images; export and retention policy are finalized in Phase 2.
- **API:** JSON endpoints under `/api/`; public share pages and OG meta rendered server-side.
- **Input safety:** user input and exercise content are untrusted data; validate, length-limit,
  and contextually escape server-side; security audit before Phase 2 deploy.

## Validation

- Static work: `node --check assets/js/script.js`, `python3 scripts/check-links.py <file.md>`,
  preview at mobile/desktop, light/dark, keyboard focus.
- Phase 2+: add backend tests, SQL migration checks, and rerun the security audit (see
  [AUDIT.md](AUDIT.md)).
