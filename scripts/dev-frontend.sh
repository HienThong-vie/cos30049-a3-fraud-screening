#!/usr/bin/env bash
# Start the Vite dev server on http://localhost:5173. It proxies /api to the back end.
# Usage (from anywhere):  bash scripts/dev-frontend.sh
set -euo pipefail

cd "$(dirname "$0")/../frontend"

# Install packages on first run so the script also works in a fresh clone or worktree.
if [ ! -d node_modules ]; then
  npm ci
fi

exec npm run dev
