#!/usr/bin/env bash
# Start the FastAPI back end with auto-reload on http://127.0.0.1:8000 (API docs at /docs).
# Usage (from anywhere):  bash scripts/dev-backend.sh      Set PORT to use another port.
# FraudLM model mode:      FRAUDLM=1 bash scripts/dev-backend.sh   (FRAUDLM_DIR defaults to ../.models/fraudlm
# beside the repository; runs without auto-reload so a code change does not reload the 6 GB model).
set -euo pipefail

cd "$(dirname "$0")/../backend"

# Use the project venv when it exists; otherwise fall back to the active Python (e.g. conda).
if [ -x .venv/Scripts/python.exe ]; then
  PY=.venv/Scripts/python.exe
elif [ -x .venv/bin/python ]; then
  PY=.venv/bin/python
else
  echo "backend/.venv not found; using python on PATH. Run scripts/setup.sh to create it." >&2
  PY=python
fi

# One OpenBLAS thread keeps CatBoost scoring from competing with itself for cores.
export OPENBLAS_NUM_THREADS=1

if [ "${FRAUDLM:-0}" = "1" ]; then
  export FRAUDLM_ENABLED=true
  export FRAUDLM_DIR="${FRAUDLM_DIR:-$(cd ../.. && pwd)/.models/fraudlm}"
  echo "FraudLM model mode on; loading from $FRAUDLM_DIR in the background."
  exec "$PY" -m uvicorn app.main:app --host 127.0.0.1 --port "${PORT:-8000}"
fi
exec "$PY" -m uvicorn app.main:app --reload --host 127.0.0.1 --port "${PORT:-8000}"
