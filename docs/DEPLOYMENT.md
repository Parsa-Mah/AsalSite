# DEPLOYMENT.md — AsalSite hosting plan

Status: plan only; nothing deployed yet. AsalSite targets the self-hosted lab VM first, with a
production host later. The lab VM already hosts another project (AriaEnglishClub); AsalSite must
stay completely separate.

## Test VM (lab, shared with AriaEnglishClub)

| Area | Detail |
| --- | --- |
| Host | AriaEnglishClubHost (VMware Workstation) |
| OS | Ubuntu 26.04.1 LTS Server |
| Resources | 1 vCPU, 1.6 GiB RAM, 9.8 GB disk — shared, so AsalSite must stay lightweight |
| Software | Node.js 22.22.1, npm 9.2.0, nginx 1.28.3, PostgreSQL 18.7, git 2.53.0 |
| Network | VMware NAT VMnet8, static 192.168.119.10/24 on `ens33`, gateway/DNS 192.168.119.2; reachable from Windows host directly; from WSL2 via SSH portproxy `127.0.0.1:2222` → `192.168.119.10:22` |
| TLS | Self-signed cert for 192.168.119.10, valid to 2029-03-27; no real domain/DNS |
| Firewall | ufw inactive (VM isolated on VMnet8; before AsalSite, nginx 80/443 and SSH are exposed; AsalSite adds 8080/8443 on VMnet8) |
| Existing Aria app | User `aria`, app `/opt/aria/AriaEnglishClub`, env `/etc/aria/aria.env`, database `aria_prod`, service `aria-english-club.service` |

These VM values come from the user's VM brief; re-verify versions (npm 9.2.0 alongside Node 22 is
atypical) and cert dates on the VM before relying on them. Do not touch Aria's service, database,
nginx blocks, secrets, or certificates when deploying AsalSite.

## Planned AsalSite layout on the test VM

Verify availability before the first deploy; adjust only with the user's agreement:

- OS user: `asal` (separate from `aria`).
- App directory: `/opt/asal/AsalSite`.
- Environment file: `/etc/asal/asal.env` (never committed; secret values stay outside git).
- Data directory: `/var/lib/asal` (including stored public share images, e.g. `/var/lib/asal/shares`).
- systemd unit: `asalsite.service`.
- Database: dedicated database `asal_prod` and dedicated role on the existing PostgreSQL 18.7;
  role is non-superuser with rights only on `asal_prod`; Node and PostgreSQL bind to loopback only.
- Ports: Node app on `127.0.0.1:3100`; nginx on `8443` HTTPS (self-signed cert for
  192.168.119.10) and `8080` HTTP redirect to HTTPS. Check free ports first; do not use Aria's
  80/443.
- nginx: separate server block (e.g. `/etc/nginx/sites-available/asalsite`, enabled separately)
  that does not alter Aria's blocks; `/learn`, `/api`, and `/s/` (public share pages and share
  images) proxied to Node. Generate a fresh self-signed cert/key for 192.168.119.10 under
  `/etc/asal/tls/` (do not copy Aria's cert); apply with `nginx -t && systemctl reload nginx`
  (reload briefly touches shared nginx). Serve static `/` from a dedicated public webroot
  containing only `index.html`, `assets/`, and public pages — or configure explicit nginx denies
  for dotfiles and non-public paths (`docs/`, `scripts/`, `AGENTS.md`, etc.); never expose `.git`,
  `.opencode`, or `.agents`.
- Resource fit: no build step, minimal dependencies, share images rendered client-side and stored
  compactly; watch the shared 9.8 GB disk and 1.6 GiB RAM.

## Deploy checklist (first time)

1. Confirm free ports, create the `asal` user/directories, and provision `asal_prod` + role; verify
   Node/PostgreSQL bind only to loopback and the role has no superuser/createdb/createrole rights.
2. Operator clones/pulls the repo (`git clone` outside OpenCode per policy; `git pull` is
   allowed), confirms pinned `package.json`/lockfile (`pg`, Node 22 engines), runs
   `npm ci --omit=dev` (ask the user before install actions), and runs SQL migrations.
3. Write `/etc/asal/asal.env` with DB URL/session secrets (not in git), enable the `systemd` unit.
4. Add the separate AsalSite nginx server block on the chosen ports, routes for `/learn`, `/api`,
   `/s/`, fresh self-signed cert under `/etc/asal/tls/`, and dotfile/non-public denies; run
   `nginx -t && systemctl reload nginx`.
5. Verify `/`, `/learn`, `/api` readiness, and `/s/<test-token>` over the VM port; never expose
   the repo root dotfiles. Rich external previews require production HTTPS — on the lab VM verify
   OG/Twitter meta tags and local share fallbacks only.

## Production gaps (later)

Real domain and trusted TLS (needed for rich link previews and full Web Share), firewall/host
hardening, off-host backups, and production data handling remain open before this leaves the lab
VM. See also the security notes in [AUDIT.md](AUDIT.md) and the stack in
[ARCHITECTURE.md](ARCHITECTURE.md).
