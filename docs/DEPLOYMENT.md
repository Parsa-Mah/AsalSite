# DEPLOYMENT.md — AsalSite hosting plan

Status: Phase 1 static preview is deployed on the lab VM via `scripts/deploy-vm.sh` (`asalsite`
nginx site on a free HTTP port in `8080`–`8099`, served from `/var/www/asal`); the deployed
preview includes `/`, `/en/`, the static `/learn` landing/login shell, and the i18n assets
(`assets/i18n/fr.json`, `assets/i18n/en.json`, `assets/js/i18n.js`). The current script also
installs the standalone Wordle prototype (`/learn/wordle/` plus `assets/js/wordle.js` and
`assets/js/wordle-words.js`) and the dictionary page (`/learn/dictionnaire/` plus
`assets/js/dictionary.js` and `assets/js/dictionary-words.js`); redeploy outside OpenCode to
publish them. The Phase 2 backend is not started. AsalSite targets the self-hosted lab VM first,
with a production host later. The lab VM already hosts another project (AriaEnglishClub);
AsalSite must stay completely separate.

## Test VM (lab, shared with AriaEnglishClub)

| Area | Detail |
| --- | --- |
| Host | AriaEnglishClubHost (VMware Workstation) |
| OS | Ubuntu 26.04.1 LTS Server |
| Resources | 1 vCPU, 1.6 GiB RAM, 9.8 GB disk — shared, so AsalSite must stay lightweight |
| Software | Node.js 22.22.1, npm 9.2.0, nginx 1.28.3, PostgreSQL 18.7, git 2.53.0 |
| Network | VMware NAT VMnet8, static 192.168.119.10/24 on `ens33`, gateway/DNS 192.168.119.2; reachable from Windows host directly; from WSL2 via SSH portproxy `127.0.0.1:2222` → `192.168.119.10:22` |
| TLS | Self-signed cert for 192.168.119.10, valid to 2029-03-27; no real domain/DNS |
| Firewall | ufw inactive (VM isolated on VMnet8; before AsalSite, nginx 80/443 and SSH are exposed; AsalSite adds 8080–8099 HTTP for the Phase 1 preview and plans 8443 HTTPS in Phase 2) |
| Existing Aria app | User `aria`, app `/opt/aria/AriaEnglishClub`, env `/etc/aria/aria.env`, database `aria_prod`, service `aria-english-club.service` |

These VM values come from the user's VM brief; re-verify versions (npm 9.2.0 alongside Node 22 is
atypical) and cert dates on the VM before relying on them. Do not touch Aria's service, database,
nginx blocks, secrets, or certificates when deploying AsalSite.

## AsalSite layout on the test VM

The Phase 1 static preview is live; verify availability and adjust only with the user's agreement
before expanding this layout for Phase 2:

- OS user: `asal` (separate from `aria`).
- Static public webroot: `/var/www/asal` (Phase 1 preview script; contains `index.html`, `en/`,
  `learn/` (including `learn/wordle/` and `learn/dictionnaire/`), and `assets/` (including
  `assets/js/i18n.js`, `assets/js/wordle.js`, `assets/js/wordle-words.js`,
  `assets/js/dictionary.js`, `assets/js/dictionary-words.js`, and `assets/i18n/`), plus the hidden
  `.asal-managed` marker). `content/`, `docs/`, `scripts/`, `assets/data/`, and tooling stay out
  of the static webroot (learning content is server-side from Phase 2).
- App directory: `/opt/asal/AsalSite`.
- Environment file: `/etc/asal/asal.env` (never committed; secret values stay outside git).
- Data directory: `/var/lib/asal` (including stored public share images, e.g. `/var/lib/asal/shares`).
- systemd unit: `asalsite.service`.
- Database: dedicated database `asal_prod` and dedicated role on the existing PostgreSQL 18.7;
  role is non-superuser with rights only on `asal_prod`; Node and PostgreSQL bind to loopback only.
- Ports: Phase 1 static preview uses HTTP on the first free port in `8080`–`8099` (usually
  `8080`; redeploys reuse the existing `asalsite` port). Phase 2 plan: Node app on
  `127.0.0.1:3100`; nginx on `8443` HTTPS (self-signed cert for 192.168.119.10) and `8080` HTTP
  redirect to HTTPS. Check free ports first; do not use Aria's 80/443.
- nginx: separate server block (`/etc/nginx/sites-available/asalsite` for the Phase 1 preview,
  enabled separately; `ASAL_SITE_NAME` overrides) that does not alter Aria's blocks; `/api` and
  `/s/` (public share pages and share images) proxied to Node; static `/learn/` served from the
  webroot as `learn/index.html` (revisit if the app shell later moves server-side). Generate a
  fresh self-signed cert/key for 192.168.119.10 under `/etc/asal/tls/` (do not copy Aria's cert); apply
  with `nginx -t && systemctl reload nginx` (reload briefly touches shared nginx). Serve static
  `/` from a dedicated public webroot containing only `index.html`, `en/`, `learn/`, `assets/`,
  and future public pages — or configure explicit nginx denies for dotfiles and non-public paths (`content/`,
  `docs/`, `scripts/`, `AGENTS.md`, etc.); never expose `.git`, `.opencode`, or `.agents`. Add baseline
  security headers on the static and proxied routes: `Content-Security-Policy` (`default-src
  'self'; script-src 'self'; style-src 'self'; img-src 'self'; object-src 'none'; frame-src
  'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'` — the static pages have
  no inline scripts or styles),
  `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and
  `Permissions-Policy`.
- Resource fit: no build step, minimal dependencies, share images rendered client-side and stored
  compactly; watch the shared 9.8 GB disk and 1.6 GiB RAM.

## Static preview deploy (Phase 1)

The current site is static, so no AsalSite Node/PostgreSQL/systemd setup is needed; an existing
SSH user with sudo (default `host`; the planned Phase 2 `asal` user is separate) is required. From
a normal terminal **outside OpenCode** (the OpenCode policy denies `ssh`), run from the repo root:

```bash
bash scripts/deploy-vm.sh
```

The script installs the current static files (`index.html`, `en/index.html`, `learn/index.html`,
`learn/wordle/index.html`, `learn/dictionnaire/index.html`, `assets/css/styles.css`,
`assets/js/script.js`, `assets/js/i18n.js`, `assets/js/wordle.js`, `assets/js/wordle-words.js`,
`assets/js/dictionary.js`, `assets/js/dictionary-words.js`, `assets/i18n/fr.json`,
`assets/i18n/en.json`) to `/var/www/asal` on the VM via SSH (marker file `.asal-managed`; extend
the script when adding pages/assets — removed files are not pruned; new locale catalogs must be
added to the script's `DEPLOY_FILES` allowlist, remote staging checks, and install lines,
currently only `fr.json` and `en.json` are deployed), and writes the separate nginx site
`/etc/nginx/sites-available/asalsite` (enabled via
`sites-enabled/asalsite`; refuses symlinks/unmanaged webroots/configs, backs up/restores the
config if `nginx -t` or reload/start fails or is interrupted, and leaves Aria's files and blocks
untouched). It picks the first free HTTP port in `8080`–`8099` (or reuses the existing `asalsite`
port), adds baseline security headers, `Cache-Control: no-cache`, `disable_symlinks on`, and
dotfile denies, runs `nginx -t`, reloads nginx (or starts it if inactive), and prints the preview
URLs (`/`, `/en/`, `/learn/`, `/learn/wordle/`, `/learn/dictionnaire/`). It requires local
`ssh`/`tar`/`timeout` and an SSH user that
exists on the VM with `sudo` plus `nginx`/`ss`/`sed`/`awk`/`grep`/`install`/`mktemp`.

| Variable | Default | Purpose |
| --- | --- | --- |
| `ASAL_VM_HOST` | auto: direct `192.168.119.10:22`, then WSL proxy `127.0.0.1:2222` | SSH host override |
| `ASAL_VM_USER` | `host` | SSH user with sudo on the VM |
| `ASAL_SSH_PORT` | auto: `22` direct, `2222` WSL proxy | SSH port override |
| `ASAL_HTTP_PORT` | auto (existing `asalsite` config, else first free `8080`–`8099`) | Force an HTTP port in `8080`–`8099` |
| `ASAL_PUBLIC_HOST` | `ASAL_VM_HOST` (`192.168.119.10` for localhost/WSL proxy) | Host shown in the printed preview URL |
| `ASAL_WEBROOT` | `/var/www/asal` | Managed static webroot: `/var/www/<name>` on the VM |
| `ASAL_SITE_NAME` | `asalsite` | Managed nginx site name under `sites-available` |

By default the script probes direct `192.168.119.10:22` first and falls back to the documented WSL
portproxy `127.0.0.1:2222` when direct is unreachable; the printed URL uses `192.168.119.10` in
that case. Run it from an interactive terminal so the SSH and `sudo` prompts have a TTY. The
Phase 1 preview is deployed from an interactive WSL terminal using this fallback; the deployed
site is reachable from the Windows host on the VMnet8 address.

Re-running the script deploys the current working tree (committed or not) and reuses the existing
port. It does not touch the database, Node, `/opt/asal`, Aria's files, or nginx blocks other than
the managed `asalsite` config.

## Deploy checklist (Phase 2 backend, first time)

1. Confirm free ports, create the `asal` user/directories, and provision `asal_prod` + role; verify
   Node/PostgreSQL bind only to loopback and the role has no superuser/createdb/createrole rights.
2. Operator clones/pulls the repo (`git clone` outside OpenCode per policy; `git pull` is
   allowed), confirms pinned `package.json`/lockfile (`pg`, Node 22 engines), runs
   `npm ci --omit=dev` (ask the user before install actions), and runs SQL migrations.
3. Write `/etc/asal/asal.env` with DB URL/session secrets (not in git), enable the `systemd` unit.
4. Replace/update the existing Phase 1 `asalsite` nginx block (or add it if absent) on the chosen
   Phase 2 ports, routes for static `/learn/` and proxied `/api` and `/s/`, fresh self-signed cert
   under `/etc/asal/tls/`, baseline security headers, and dotfile/non-public denies; update CSP
   (`form-action`/`connect-src`) when the login form and API calls become active; if the Phase 1
   preview occupies `8080`, move it via `ASAL_HTTP_PORT` or retire it before adding the
   `8080`→`8443` redirect; run `nginx -t && systemctl reload nginx`.
5. Verify `/`, `/en/`, `/learn/`, `/learn/wordle/`, `/learn/dictionnaire/?mot=ecole`, `/api` readiness, and `/s/<test-token>` over the VM port; never
   expose the repo root dotfiles. Rich external previews require production HTTPS — on the lab VM
   verify OG/Twitter meta tags and local share fallbacks only.

## Production gaps (later)

Real domain and trusted TLS (needed for rich link previews and full Web Share), firewall/host
hardening, off-host backups, and production data handling remain open before this leaves the lab
VM. When the production origin is decided, switch the relative `hreflang` alternates to absolute
URLs (optionally adding `x-default`). See also the security notes in [AUDIT.md](AUDIT.md) and the
stack in [ARCHITECTURE.md](ARCHITECTURE.md).
