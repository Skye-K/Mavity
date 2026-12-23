#!/bin/bash
set -e
DIR="$(cd "$(dirname "$0")" && pwd)"
unset ELECTRON_RUN_AS_NODE

if ! curl -sf http://127.0.0.1:9222/json/list >/dev/null 2>&1; then
  if [ -d "/Applications/Antigravity.app" ]; then
    echo "[Mavity] Launching Antigravity with remote debugging port 9222..."
    open -a "/Applications/Antigravity.app" --args --remote-debugging-port=9222 --remote-allow-origins=*
    sleep 3
  else
    echo "[Mavity] Please launch Antigravity with: --remote-debugging-port=9222 --remote-allow-origins=*"
  fi
fi

cd "$DIR"
node scripts/launch.js
