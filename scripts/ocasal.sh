#!/usr/bin/env bash
# Open OpenCode in the AsalSite website project on the Linux filesystem.
set -euo pipefail

cd "$HOME/Projects/AsalSite"

if command -v opencode >/dev/null 2>&1; then
    exec opencode "$@"
else
    exec "$HOME/.opencode/bin/opencode" "$@"
fi
