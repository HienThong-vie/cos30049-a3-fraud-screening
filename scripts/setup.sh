#!/usr/bin/env bash
# One-time setup for macOS, Linux or Git Bash: creates backend/.venv, installs the pinned
# Python packages and installs the front-end packages from package-lock.json.
# Usage (from anywhere):  bash scripts/setup.sh
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"

# Prefer Python 3.12 (the project target) and fall back to whatever python3/python is on PATH.
if command -v python3.12 >/dev/null 2>&1; then
  PYTHON=python3.12
elif command -v python3 >/dev/null 2>&1; then
  PYTHON=python3
else
  PYTHON=python
fi

echo "Creating backend virtual environment with $($PYTHON --version)..."
cd "$ROOT_DIR/backend"
"$PYTHON" -m venv .venv

# Windows venvs put the interpreter in Scripts/, POSIX venvs in bin/.
if [ -x .venv/Scripts/python.exe ]; then VENV_PY=.venv/Scripts/python.exe; else VENV_PY=.venv/bin/python; fi
"$VENV_PY" -m pip install --upgrade pip
"$VENV_PY" -m pip install -r requirements.txt

echo "Installing front-end packages..."
cd "$ROOT_DIR/frontend"
npm ci

echo "Setup complete. Start the servers with scripts/dev-backend.sh and scripts/dev-frontend.sh."
