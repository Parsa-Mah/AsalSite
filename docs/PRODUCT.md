# PRODUCT.md — AsalSite product plan

Status: product plan approved 2026-12-30; implementation not started; open decisions listed below.
The repository is still the placeholder static scaffold. This file owns product scope, learner
features, sharing defaults, and the roadmap; technical design lives in
[ARCHITECTURE.md](ARCHITECTURE.md).

## Purpose and identity

- AsalSite introduces **Asal Mahtab**, a French teacher, and hosts a companion app for practising
  French.
- Name story: *Asal* (Persian: honey) and *Mahtab* (Persian: moonlight) — usable in the teacher
  introduction.
- Initial language is **French** for both the interface and learning content. The architecture
  separates UI locales from learning languages so more of each can be added later without new code.

## Site areas

| Path | Area | Access |
| --- | --- | --- |
| `/` | Teacher introduction (Asal Mahtab, teaching approach, lessons, contact) | Public |
| `/learn` | Practice app: games, puzzles, login, learner dashboard | Public landing/login; games partially public, dashboard login-only |
| `/s/<token>` | Public share page for a learner-created progress share | Public with unguessable link, opt-in, `noindex` |

## Learning experience

- **Guests:** can play a curated set of fixed games and puzzles. **No guest statistics** are
  produced: no application-level practice events, tracking, or analytics are saved (standard
  server access logs are operational only, with retention defined before backend deploy).
- **Logged-in learners:**
  - Procedural/personalized games driven by the learner's progress and skill profile.
  - Every result is recorded as a practice event with active learning time and skill tags.
  - Full learner dashboard, login-only (see below).
- **Full learner dashboard (login-only):**
  - Minutes spent learning each day, calendar heatmap, streaks, session history.
  - Study-time patterns (time of day / day of week).
  - Strengths and weaknesses per skill (accuracy + recency), accuracy trend over time, per-skill
    mastery charts.
- **i18n:** both UI locales and learning languages are core requirements; French first.

## Public sharing

Sharing is opt-in per link; dashboards stay private. Defaults approved:

- Learner explicitly creates a share link; nothing is public until then.
- Display identity is a nickname chosen at share time; default is a generic label such as
  "French learner". Never auto-publish real name, email, or account ID.
- Default visible stats: summary (streak, total study minutes, skill breakdown) with per-stat
  toggles; a minimal card option is available.
- The page is `/s/<unguessable token>` with `noindex, nofollow`, viewable by anyone with the link,
  and stays active until revoked or regenerated; optional expiry is offered.
- Share images: OG preview (1200×630) plus feed (1080×1080) and story (1080×1920) cards; targets
  include Instagram, LinkedIn, WhatsApp, Telegram via native share sheet, copy link, plain intent
  URLs, and download fallback (see [ARCHITECTURE.md](ARCHITECTURE.md)).
- Revoked links show a neutral "no longer available" page; share images are deleted on
  revoke/regenerate, and account deletion removes credentials, practice events, shares, and share
  images.

## Monetization principles

- A very generous free tier is a product requirement; the free/paid boundary and pricing are
  decided later.
- Entitlements are enforced server-side, never trusted from client state.
- Payment provider decision comes with a privacy review; no third-party trackers or SDKs.
- Anything shipped as a static file is publicly downloadable, so truly premium content requires
  server-side delivery.

## Roadmap

| Phase | Scope | Status |
| --- | --- | --- |
| 1. Teacher section + static foundations | `/` copy/design for Asal Mahtab, `/learn` landing/login shell, i18n string system, content schema with skill tags and levels, visual direction. Static, no backend. | Next — not started |
| 2. Backend + accounts + games | Approved Node/PostgreSQL stack deployed to test VM; auth; curated guest games (no tracking); login-only procedural games with practice events and active-time tracking. | Planned |
| 3. Dashboard + public sharing | Full login-only dashboard and public share pages/cards shipped together. | Planned |
| 4. Monetization | Generous free tier, server-side entitlements, payment provider. | Planned — details later |

## Open decisions

- Login identifier: email + password (recommended) or username + password (more student-friendly)?
  Decide when starting Phase 2.
- First game/puzzle types and content packs: decide when starting Phase 2.
- Teacher section language mix (French-only vs. bilingual): confirm when starting Phase 1.
- Monetization tiers, pricing, and payment provider: decide in Phase 4.
- Data export/retention policy and locale URL strategy: finalize in Phases 1–2.
- Production hosting domain/TLS: later; test VM comes first.
