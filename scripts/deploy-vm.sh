#!/usr/bin/env bash
# Deploy the current static AsalSite pages to the lab VM over SSH + nginx.
# Run OUTSIDE OpenCode: the OpenCode policy denies ssh/scp/network shell commands.
#
# Usage: bash scripts/deploy-vm.sh
#
# Environment overrides:
#   ASAL_VM_HOST      SSH host (default: auto — direct 192.168.119.10:22, then WSL proxy 127.0.0.1:2222)
#   ASAL_VM_USER      SSH user with sudo on the VM (default: host)
#   ASAL_SSH_PORT     SSH port (default: auto — 22 for direct, 2222 for WSL proxy)
#   ASAL_HTTP_PORT    Force the HTTP port in 8080-8099 (default: reuse existing asalsite config,
#                     else first free port in 8080-8099)
#   ASAL_PUBLIC_HOST  Host shown in the printed preview URL (default: ASAL_VM_HOST; 192.168.119.10
#                     when connecting via localhost/WSL proxy)
#   ASAL_WEBROOT      Managed static webroot: /var/www/<name> (default: /var/www/asal)
#   ASAL_SITE_NAME    nginx site name under sites-available (default: asalsite)

set -euo pipefail

VM_HOST="${ASAL_VM_HOST:-}"
VM_USER="${ASAL_VM_USER:-host}"
SSH_PORT="${ASAL_SSH_PORT:-}"
PUBLIC_HOST="${ASAL_PUBLIC_HOST:-}"
WEBROOT="${ASAL_WEBROOT:-/var/www/asal}"
SITE_NAME="${ASAL_SITE_NAME:-asalsite}"
PORT_REQUESTED="${ASAL_HTTP_PORT:-}"
PORT_MIN=8080
PORT_MAX=8099

if ! [[ "$WEBROOT" =~ ^/var/www/[A-Za-z0-9_-]+$ ]]; then
  echo "ASAL_WEBROOT must be a direct child of /var/www (e.g. /var/www/asal): $WEBROOT" >&2
  exit 2
fi

if ! [[ "$SITE_NAME" =~ ^[A-Za-z0-9_-]+$ ]]; then
  echo "Invalid ASAL_SITE_NAME: $SITE_NAME" >&2
  exit 2
fi

if [ -n "$PORT_REQUESTED" ]; then
  if ! [[ "$PORT_REQUESTED" =~ ^[0-9]+$ ]]; then
    echo "ASAL_HTTP_PORT must be numeric: $PORT_REQUESTED" >&2
    exit 2
  fi
  PORT_REQUESTED=$((10#$PORT_REQUESTED))
  if [ "$PORT_REQUESTED" -lt "$PORT_MIN" ] || [ "$PORT_REQUESTED" -gt "$PORT_MAX" ]; then
    echo "ASAL_HTTP_PORT must be between $PORT_MIN and $PORT_MAX: $PORT_REQUESTED" >&2
    exit 2
  fi
fi

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

DEPLOY_FILES=(
  index.html
  en/index.html
  learn/index.html
  learn/wordle/index.html
  learn/dictionnaire/index.html
  assets/css/styles.css
  assets/js/script.js
  assets/js/i18n.js
  assets/js/wordle.js
  assets/js/wordle-words.js
  assets/js/dictionary.js
  assets/js/dictionary-words.js
  assets/i18n/fr.json
  assets/i18n/en.json
)

for required_dir in en learn learn/wordle learn/dictionnaire assets assets/css assets/js assets/i18n; do
  if [ ! -d "$required_dir" ] || [ -L "$required_dir" ]; then
    echo "Missing or unsafe required directory (symlinks refused): $required_dir" >&2
    exit 1
  fi
done

for required_file in "${DEPLOY_FILES[@]}"; do
  if [ ! -f "$required_file" ] || [ -L "$required_file" ]; then
    echo "Missing or unsafe required file (symlinks refused): $required_file" >&2
    exit 1
  fi
done

for required_command in ssh tar timeout; do
  if ! command -v "$required_command" >/dev/null 2>&1; then
    echo "Required command not found locally: $required_command" >&2
    exit 1
  fi
done

tcp_reachable() {
  timeout 3 bash -c 'exec 3<>"/dev/tcp/$1/$2"' _ "$1" "$2" >/dev/null 2>&1
}

if [ -z "$VM_HOST" ]; then
  if tcp_reachable 192.168.119.10 22; then
    VM_HOST=192.168.119.10
    SSH_PORT="${SSH_PORT:-22}"
  elif tcp_reachable 127.0.0.1 2222; then
    VM_HOST=127.0.0.1
    SSH_PORT="${SSH_PORT:-2222}"
    echo "Direct VM address 192.168.119.10:22 is unreachable; using WSL SSH portproxy 127.0.0.1:2222." >&2
  else
    VM_HOST=192.168.119.10
    SSH_PORT="${SSH_PORT:-22}"
    echo "Warning: VM SSH unreachable on 192.168.119.10:22 and 127.0.0.1:2222; trying $VM_HOST:$SSH_PORT." >&2
  fi
else
  SSH_PORT="${SSH_PORT:-22}"
fi

if ! [[ "$SSH_PORT" =~ ^[0-9]+$ ]]; then
  echo "ASAL_SSH_PORT must be numeric: $SSH_PORT" >&2
  exit 2
fi

if [ -z "$PUBLIC_HOST" ]; then
  case "$VM_HOST" in
    127.0.0.1|localhost) PUBLIC_HOST=192.168.119.10 ;;
    *) PUBLIC_HOST="$VM_HOST" ;;
  esac
fi

TARGET="$VM_USER@$VM_HOST"
LOCAL_TMP="$(mktemp -d)"
REMOTE_TMP=""
SSH_OPTS=(
  -p "$SSH_PORT"
  -o ConnectTimeout=10
  -o ControlMaster=auto
  -o ControlPath="$LOCAL_TMP/ssh.sock"
  -o ControlPersist=30
)

cleanup() {
  if [ -n "$REMOTE_TMP" ]; then
    ssh "${SSH_OPTS[@]}" "$TARGET" "rm -rf -- '$REMOTE_TMP'" >/dev/null 2>&1 || true
  fi
  if [ -S "$LOCAL_TMP/ssh.sock" ]; then
    ssh -S "$LOCAL_TMP/ssh.sock" -O exit "$TARGET" >/dev/null 2>&1 || true
  fi
  rm -rf -- "$LOCAL_TMP"
}
trap cleanup EXIT

cat > "$LOCAL_TMP/install-remote.sh" <<'REMOTE'
#!/usr/bin/env bash
set -euo pipefail
umask 022
trap 'exit 130' INT
trap 'exit 143' TERM

WEBROOT="$1"
SITE_NAME="$2"
PORT_REQUESTED="$3"
PORT_MIN="$4"
PORT_MAX="$5"
STAGING="$6"

MANAGED_MARKER="Managed by AsalSite scripts/deploy-vm.sh"
WEBROOT_MARKER_NAME=".asal-managed"

if [ "$(id -u)" -ne 0 ]; then
  echo "install-remote.sh must run as root" >&2
  exit 1
fi

for required_command in nginx ss sed awk grep install mktemp; do
  if ! command -v "$required_command" >/dev/null 2>&1; then
    echo "Required command not found on the VM: $required_command" >&2
    exit 1
  fi
done

if ! [[ "$PORT_MIN" =~ ^[0-9]+$ ]] || ! [[ "$PORT_MAX" =~ ^[0-9]+$ ]]; then
  echo "Invalid port range: $PORT_MIN-$PORT_MAX" >&2
  exit 1
fi

if ! [[ "$WEBROOT" =~ ^/var/www/[A-Za-z0-9_-]+$ ]]; then
  echo "Refusing unsafe webroot: $WEBROOT" >&2
  exit 1
fi

if ! [[ "$SITE_NAME" =~ ^[A-Za-z0-9_-]+$ ]]; then
  echo "Refusing unsafe site name: $SITE_NAME" >&2
  exit 1
fi

if [ -n "$PORT_REQUESTED" ]; then
  if ! [[ "$PORT_REQUESTED" =~ ^[0-9]+$ ]]; then
    echo "Invalid requested port: $PORT_REQUESTED" >&2
    exit 1
  fi
  PORT_REQUESTED=$((10#$PORT_REQUESTED))
  if [ "$PORT_REQUESTED" -lt "$PORT_MIN" ] || [ "$PORT_REQUESTED" -gt "$PORT_MAX" ]; then
    echo "Requested port must be between $PORT_MIN and $PORT_MAX: $PORT_REQUESTED" >&2
    exit 1
  fi
fi

if [ -L "$STAGING" ] || [ ! -d "$STAGING" ]; then
  echo "Staging directory is missing or unsafe" >&2
  exit 1
fi
for staging_dir in en learn learn/wordle learn/dictionnaire assets assets/css assets/js assets/i18n; do
  if [ ! -d "$STAGING/$staging_dir" ] || [ -L "$STAGING/$staging_dir" ]; then
    echo "Staging directory is missing or unsafe: $staging_dir" >&2
    exit 1
  fi
done
for staging_file in index.html en/index.html learn/index.html learn/wordle/index.html learn/dictionnaire/index.html assets/css/styles.css assets/js/script.js assets/js/i18n.js assets/js/wordle.js assets/js/wordle-words.js assets/js/dictionary.js assets/js/dictionary-words.js assets/i18n/fr.json assets/i18n/en.json; do
  if [ ! -f "$STAGING/$staging_file" ] || [ -L "$STAGING/$staging_file" ]; then
    echo "Staging file is missing or unsafe: $staging_file" >&2
    exit 1
  fi
done

CONFIG="/etc/nginx/sites-available/$SITE_NAME"
ENABLED="/etc/nginx/sites-enabled/$SITE_NAME"

if [ -e "$CONFIG" ] || [ -L "$CONFIG" ]; then
  if [ ! -f "$CONFIG" ] || ! grep -Fq "$MANAGED_MARKER" "$CONFIG"; then
    echo "Refusing to overwrite unmanaged nginx config: $CONFIG" >&2
    exit 1
  fi
fi

if [ -e "$ENABLED" ] || [ -L "$ENABLED" ]; then
  if [ ! -L "$ENABLED" ] || [ "$(readlink -f "$ENABLED")" != "$CONFIG" ]; then
    echo "Refusing to replace unmanaged nginx enabled link: $ENABLED" >&2
    exit 1
  fi
fi

if ! nginx -t >/dev/null 2>&1; then
  echo "Existing nginx config is invalid; aborting before changes (run nginx -t on the VM)" >&2
  exit 1
fi

EXISTING_PORT=""
if [ -f "$CONFIG" ]; then
  EXISTING_PORT="$(sed -n '/^[[:space:]]*listen[[:space:]]*[0-9][0-9]*/{s/^[[:space:]]*listen[[:space:]]*\([0-9][0-9]*\).*/\1/p;q;}' "$CONFIG")"
  if [ -n "$EXISTING_PORT" ]; then
    if ! [[ "$EXISTING_PORT" =~ ^[0-9]+$ ]]; then
      echo "Existing asalsite config has an invalid listen port" >&2
      exit 1
    fi
    EXISTING_PORT=$((10#$EXISTING_PORT))
    if [ "$EXISTING_PORT" -lt "$PORT_MIN" ] || [ "$EXISTING_PORT" -gt "$PORT_MAX" ]; then
      echo "Existing asalsite config uses a port outside $PORT_MIN-$PORT_MAX: $EXISTING_PORT" >&2
      exit 1
    fi
  fi
fi

if ! USED_PORTS="$(ss -ltnH 2>/dev/null | awk '{print $4}' | sed -n 's/.*:\([0-9][0-9]*\)$/\1/p' | sort -u)"; then
  echo "Failed to inspect listening ports with ss" >&2
  exit 1
fi
port_in_use() {
  printf '%s\n' "$USED_PORTS" | grep -qx -- "$1"
}

port_owned_by_nginx() {
  ss -ltnpH 2>/dev/null | grep -E "[:.]$1[[:space:]]" | grep nginx >/dev/null
}

if [ -n "$EXISTING_PORT" ] && port_in_use "$EXISTING_PORT" && ! port_owned_by_nginx "$EXISTING_PORT"; then
  echo "Existing asalsite port $EXISTING_PORT is in use by another process" >&2
  exit 1
fi

PORT=""
if [ -n "$PORT_REQUESTED" ]; then
  if [ "$PORT_REQUESTED" != "$EXISTING_PORT" ] && port_in_use "$PORT_REQUESTED"; then
    echo "Requested port $PORT_REQUESTED is already in use on the VM" >&2
    exit 1
  fi
  PORT="$PORT_REQUESTED"
elif [ -n "$EXISTING_PORT" ]; then
  PORT="$EXISTING_PORT"
else
  for candidate in $(seq "$PORT_MIN" "$PORT_MAX"); do
    if ! port_in_use "$candidate"; then
      PORT="$candidate"
      break
    fi
  done
fi

if [ -z "$PORT" ]; then
  echo "No free port found in $PORT_MIN-$PORT_MAX on the VM" >&2
  exit 1
fi

WEBROOT_MARKER="$WEBROOT/$WEBROOT_MARKER_NAME"
if [ -L "$WEBROOT" ]; then
  echo "Refusing symlink webroot: $WEBROOT" >&2
  exit 1
fi
if [ -e "$WEBROOT" ] && [ ! -d "$WEBROOT" ]; then
  echo "Refusing webroot that is not a directory: $WEBROOT" >&2
  exit 1
fi
if [ -d "$WEBROOT" ] && [ ! -f "$WEBROOT_MARKER" ] && [ -n "$(ls -A "$WEBROOT")" ]; then
  echo "Refusing non-empty unmanaged webroot: $WEBROOT" >&2
  exit 1
fi

for webroot_entry in "$WEBROOT/en" "$WEBROOT/learn" "$WEBROOT/learn/wordle" "$WEBROOT/learn/dictionnaire" "$WEBROOT/assets" "$WEBROOT/assets/css" "$WEBROOT/assets/js" "$WEBROOT/assets/i18n"; do
  if [ -L "$webroot_entry" ] || { [ -e "$webroot_entry" ] && [ ! -d "$webroot_entry" ]; }; then
    echo "Refusing unsafe webroot entry: $webroot_entry" >&2
    exit 1
  fi
done

install -d -m 0755 "$WEBROOT" "$WEBROOT/en" "$WEBROOT/learn" "$WEBROOT/learn/wordle" "$WEBROOT/learn/dictionnaire" "$WEBROOT/assets/css" "$WEBROOT/assets/js" "$WEBROOT/assets/i18n"
printf '%s\n' "$MANAGED_MARKER" > "$WEBROOT_MARKER"
chmod 0644 "$WEBROOT_MARKER"
install -m 0644 "$STAGING/index.html" "$WEBROOT/index.html"
install -m 0644 "$STAGING/en/index.html" "$WEBROOT/en/index.html"
install -m 0644 "$STAGING/learn/index.html" "$WEBROOT/learn/index.html"
install -m 0644 "$STAGING/learn/wordle/index.html" "$WEBROOT/learn/wordle/index.html"
install -m 0644 "$STAGING/learn/dictionnaire/index.html" "$WEBROOT/learn/dictionnaire/index.html"
install -m 0644 "$STAGING/assets/css/styles.css" "$WEBROOT/assets/css/styles.css"
install -m 0644 "$STAGING/assets/js/script.js" "$WEBROOT/assets/js/script.js"
install -m 0644 "$STAGING/assets/js/i18n.js" "$WEBROOT/assets/js/i18n.js"
install -m 0644 "$STAGING/assets/js/wordle.js" "$WEBROOT/assets/js/wordle.js"
install -m 0644 "$STAGING/assets/js/wordle-words.js" "$WEBROOT/assets/js/wordle-words.js"
install -m 0644 "$STAGING/assets/js/dictionary.js" "$WEBROOT/assets/js/dictionary.js"
install -m 0644 "$STAGING/assets/js/dictionary-words.js" "$WEBROOT/assets/js/dictionary-words.js"
install -m 0644 "$STAGING/assets/i18n/fr.json" "$WEBROOT/assets/i18n/fr.json"
install -m 0644 "$STAGING/assets/i18n/en.json" "$WEBROOT/assets/i18n/en.json"

CONFIG_EXISTED=0
if [ -f "$CONFIG" ]; then
  CONFIG_EXISTED=1
fi
ENABLED_EXISTED=0
if [ -L "$ENABLED" ]; then
  ENABLED_EXISTED=1
fi

CONFIG_CHANGED=0
DEPLOY_OK=0
NEW_CONFIG="$(mktemp /tmp/asalsite-nginx.XXXXXX)"
BACKUP_CONFIG="$(mktemp /tmp/asalsite-nginx-backup.XXXXXX)"

rollback_nginx() {
  if [ "$CONFIG_EXISTED" -eq 1 ]; then
    cp -p -- "$BACKUP_CONFIG" "$CONFIG"
  else
    rm -f -- "$CONFIG"
  fi
  if [ "$ENABLED_EXISTED" -eq 1 ]; then
    ln -sfn "$CONFIG" "$ENABLED"
  else
    rm -f -- "$ENABLED"
  fi
}

cleanup_remote() {
  if [ "$CONFIG_CHANGED" -eq 1 ] && [ "$DEPLOY_OK" -ne 1 ]; then
    rollback_nginx || true
  fi
  rm -f -- "$NEW_CONFIG" "$BACKUP_CONFIG"
}
trap cleanup_remote EXIT

if [ "$CONFIG_EXISTED" -eq 1 ]; then
  cp -p -- "$CONFIG" "$BACKUP_CONFIG"
fi

cat > "$NEW_CONFIG" <<EOF
# Managed by AsalSite scripts/deploy-vm.sh — static Phase 1 preview.
server {
    listen $PORT;
    server_name _;

    root $WEBROOT;
    index index.html;
    charset utf-8;
    disable_symlinks on;

    add_header Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header Permissions-Policy "camera=(), microphone=(), geolocation=()" always;
    add_header Cache-Control "no-cache" always;

    location / {
        try_files \$uri \$uri/ =404;
    }

    location ~ /\. {
        deny all;
    }
}
EOF

CONFIG_CHANGED=1
install -m 0644 "$NEW_CONFIG" "$CONFIG"
ln -sfn "$CONFIG" "$ENABLED"

if ! nginx -t; then
  rollback_nginx
  CONFIG_CHANGED=0
  echo "nginx configuration test failed; restored previous asalsite config" >&2
  exit 1
fi

if command -v systemctl >/dev/null 2>&1 && systemctl is-active --quiet nginx; then
  if ! systemctl reload nginx; then
    rollback_nginx
    CONFIG_CHANGED=0
    echo "nginx reload failed; restored previous asalsite config" >&2
    exit 1
  fi
elif command -v systemctl >/dev/null 2>&1; then
  if ! systemctl start nginx; then
    rollback_nginx
    CONFIG_CHANGED=0
    echo "nginx start failed; restored previous asalsite config" >&2
    exit 1
  fi
elif ! nginx -s reload; then
  rollback_nginx
  CONFIG_CHANGED=0
  echo "nginx reload failed; restored previous asalsite config" >&2
  exit 1
fi

DEPLOY_OK=1
printf '%s' "$PORT" > "$STAGING/port"
echo "Installed static files to $WEBROOT on port $PORT"
REMOTE

echo "Connecting to $TARGET (port $SSH_PORT)..."
REMOTE_TMP="$(ssh "${SSH_OPTS[@]}" "$TARGET" "mktemp -d /tmp/asal-deploy.XXXXXX")"

if ! [[ "$REMOTE_TMP" =~ ^/tmp/asal-deploy\.[A-Za-z0-9]+$ ]]; then
  echo "Unexpected remote temp directory: $REMOTE_TMP" >&2
  REMOTE_TMP=""
  exit 1
fi

tar -czf - -C "$REPO_ROOT" "${DEPLOY_FILES[@]}" -C "$LOCAL_TMP" install-remote.sh \
  | ssh "${SSH_OPTS[@]}" "$TARGET" "tar -xzf - -C '$REMOTE_TMP'"

ssh "${SSH_OPTS[@]}" -t "$TARGET" \
  "sudo bash '$REMOTE_TMP/install-remote.sh' '$WEBROOT' '$SITE_NAME' '$PORT_REQUESTED' '$PORT_MIN' '$PORT_MAX' '$REMOTE_TMP'"

DEPLOYED_PORT="$(ssh "${SSH_OPTS[@]}" "$TARGET" "cat '$REMOTE_TMP/port'")"

echo
echo "AsalSite static preview is live:"
echo "  http://$PUBLIC_HOST:$DEPLOYED_PORT/"
echo "  http://$PUBLIC_HOST:$DEPLOYED_PORT/en/"
echo "  http://$PUBLIC_HOST:$DEPLOYED_PORT/learn/"
echo "  http://$PUBLIC_HOST:$DEPLOYED_PORT/learn/wordle/"
echo "  http://$PUBLIC_HOST:$DEPLOYED_PORT/learn/dictionnaire/"
echo
echo "Re-run this script after local edits to update the preview; the existing port is reused."
